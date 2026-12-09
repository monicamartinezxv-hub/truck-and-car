import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getSession } from '@/lib/auth';
import { backupFilePath } from '@/lib/backups';

/**
 * Descarga de un respaldo del historial (`/respaldos`).
 * Solo `admin`, igual que el módulo; el archivo se sirve desde `backups/db`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return new Response('No autorizado', { status: 403 });
  }

  const { name } = await params;
  const file = await backupFilePath('db', name);
  if (!file) {
    return new Response('Respaldo no encontrado', { status: 404 });
  }

  const data = await readFile(file);
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${path.basename(file)}"`,
      'Content-Length': String(data.byteLength),
      'Cache-Control': 'no-store',
    },
  });
}
