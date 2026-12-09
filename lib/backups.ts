import { spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(ROOT, 'backups');
const TZ = 'America/Asuncion';

export type BackupKind = 'db' | 'app';

export type BackupEntry = {
  name: string;
  kind: BackupKind;
  size: number;
  createdAt: Date;
  automatic: boolean;
};

async function listFolder(kind: BackupKind, folder: string): Promise<BackupEntry[]> {
  const dir = path.join(BACKUP_DIR, folder);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }

  const entries = await Promise.all(
    names.map(async (name): Promise<BackupEntry | null> => {
      const info = await stat(path.join(dir, name)).catch(() => null);
      if (!info || !info.isFile()) return null;
      return {
        name,
        kind,
        size: info.size,
        createdAt: info.mtime,
        automatic: name.includes('-auto-'),
      };
    }),
  );

  return entries.filter((entry): entry is BackupEntry => entry !== null);
}

/** Respaldos de base y de código, del más nuevo al más viejo. */
export async function listBackups(): Promise<BackupEntry[]> {
  const [db, app] = await Promise.all([listFolder('db', 'db'), listFolder('app', 'app')]);
  return [...db, ...app].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export type BackupResult = { ok: boolean; message: string };

/**
 * Crea un respaldo completo (base + código) con el mismo script que usa el
 * servicio automático. Devuelve el resultado para mostrarlo como aviso.
 */
export function runBackup(origin: 'manual' | 'auto' = 'manual'): Promise<BackupResult> {
  return new Promise((resolve) => {
    const child = spawn('sh', [path.join(ROOT, 'scripts', 'backup-run.sh'), 'all'], {
      cwd: ROOT,
      env: {
        ...process.env,
        APP_ROOT: ROOT,
        BACKUP_DIR,
        BACKUP_ORIGIN: origin,
      },
    });

    let output = '';
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      output += String(chunk);
    });
    child.on('error', (error) => resolve({ ok: false, message: error.message }));
    child.on('close', (code) => {
      const lines = output.trim().split('\n').filter(Boolean);
      resolve({
        ok: code === 0,
        message:
          code === 0 ? lines.join(' · ') : (lines[lines.length - 1] ?? 'error desconocido'),
      });
    });
  });
}

/**
 * Ruta absoluta de un respaldo ya creado, o null si el nombre no es válido
 * (con barras o `..`) o el archivo no existe. La usa la descarga del historial.
 */
export async function backupFilePath(kind: BackupKind, name: string): Promise<string | null> {
  if (!name || path.basename(name) !== name) return null;
  const full = path.join(BACKUP_DIR, kind, name);
  const info = await stat(full).catch(() => null);
  return info?.isFile() ? full : null;
}

/** Días en que corre la copia automática (domingo no). */
const AUTO_WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

/** Hora y día de la semana en Asunción, sin depender del reloj del contenedor. */
function asuncionClock(now: Date): { weekday: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { weekday: value('weekday'), minutes: Number(value('hour')) * 60 + Number(value('minute')) };
}

/** `BACKUP_AT` (`HH:MM`, por defecto 20:00) en minutos desde la medianoche. */
export function backupAtMinutes(): number {
  const [hour, minute] = (process.env.BACKUP_AT || '20:00').split(':').map(Number);
  return (Number.isFinite(hour) ? hour : 20) * 60 + (Number.isFinite(minute) ? minute : 0);
}

/** La copia automática corre de lunes a sábado a partir de la hora configurada. */
export function backupDue(now: Date = new Date(), at: number = backupAtMinutes()): boolean {
  const { weekday, minutes } = asuncionClock(now);
  return AUTO_WEEKDAYS.has(weekday) && minutes >= at;
}

/** Fecha de Asunción como `YYYYMMDD`, el sello que llevan los nombres de archivo. */
export function asuncionStamp(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replaceAll('-', '');
}

/** Copia de la base del día en curso, si ya se creó. */
export async function todaysDbBackup(now: Date = new Date()): Promise<BackupEntry | null> {
  const stamp = asuncionStamp(now);
  const entries = await listFolder('db', 'db');
  return (
    entries
      .filter((entry) => entry.name.includes(stamp))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
  );
}

export function formatBackupSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
