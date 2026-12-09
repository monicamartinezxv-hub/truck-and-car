import { getSession } from '@/lib/auth';
import { backupDue, runBackup, todaysDbBackup } from '@/lib/backups';

/**
 * Copia automática del día. La consulta `AutoBackupDownload` mientras hay una
 * pestaña abierta: si ya pasó la hora (lunes a sábado) crea la copia de la base
 * cuando falta y devuelve su nombre para que el navegador la descargue.
 */
export async function POST() {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return Response.json({ due: false }, { status: 403 });
  }

  if (!backupDue()) return Response.json({ due: false });

  const existing = await todaysDbBackup();
  if (existing) return Response.json({ due: true, name: existing.name });

  const result = await runBackup('auto');
  if (!result.ok) {
    return Response.json({ due: true, name: null, error: result.message });
  }

  const created = await todaysDbBackup();
  return Response.json({ due: true, name: created?.name ?? null });
}
