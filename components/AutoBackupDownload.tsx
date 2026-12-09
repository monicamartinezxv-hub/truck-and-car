'use client';

import { useEffect } from 'react';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Modo privado o almacenamiento bloqueado: la copia ya se descargó igual.
  }
}

/**
 * Descarga automática del respaldo diario. Mientras hay una pestaña abierta
 * consulta al servidor si ya es la hora (lunes a sábado); cuando la copia del
 * día está lista la baja una sola vez por dispositivo.
 */
export default function AutoBackupDownload() {
  useEffect(() => {
    let stopped = false;
    const downloaded = new Set<string>();

    const tick = async () => {
      if (stopped) return;
      try {
        const res = await fetch('/api/respaldos/auto', { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as { name?: string | null };
        const name = data?.name;
        if (!name || downloaded.has(name)) return;

        const key = `tc-auto-backup:${name}`;
        if (readFlag(key)) return;
        downloaded.add(name);

        const link = document.createElement('a');
        link.href = `/api/respaldos/${encodeURIComponent(name)}`;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        writeFlag(key);
      } catch {
        // Sin red o el servidor ocupado: se reintenta en el próximo ciclo.
      }
    };

    void tick();
    const id = setInterval(tick, 60_000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, []);

  return null;
}
