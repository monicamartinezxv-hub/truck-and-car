'use client';

import { Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '@/lib/format';

export type ExtraDraft = {
  key: string;
  description: string;
  /** Costo tipeado por el usuario; se convierte a número al enviar. */
  cost: string;
};

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `k-${Date.now()}-${Math.random()}`;

/**
 * Bloque de filas libres (descripción + costo) para la mano de obra y los
 * otros servicios de un trabajo. El total general lo calcula `JobForm`.
 */
export default function JobExtraLines({
  title,
  addLabel,
  placeholder,
  emptyMessage,
  lines,
  onChange,
}: {
  title: string;
  addLabel: string;
  placeholder: string;
  emptyMessage: string;
  lines: ExtraDraft[];
  onChange: (lines: ExtraDraft[]) => void;
}) {
  const subtotal = lines.reduce((sum, line) => sum + (Number(line.cost) || 0), 0);

  const add = () => onChange([...lines, { key: newKey(), description: '', cost: '' }]);
  const update = (key: string, patch: Partial<ExtraDraft>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const remove = (key: string) => onChange(lines.filter((line) => line.key !== key));

  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>

      {lines.length === 0 ? (
        <p className="py-2 text-sm text-slate-500">{emptyMessage}</p>
      ) : (
        <div className="space-y-2">
          {lines.map((line) => (
            <div key={line.key} className="grid gap-2 sm:grid-cols-[2fr_auto_auto] sm:items-end">
              <div>
                <label className="label" htmlFor={`extra-desc-${line.key}`}>
                  Descripción
                </label>
                <input
                  id={`extra-desc-${line.key}`}
                  className="input"
                  placeholder={placeholder}
                  value={line.description}
                  onChange={(event) => update(line.key, { description: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor={`extra-cost-${line.key}`}>
                  Costo (Gs.)
                </label>
                <input
                  id={`extra-cost-${line.key}`}
                  type="number"
                  min="0"
                  step="any"
                  className="input w-36"
                  value={line.cost}
                  onChange={(event) => update(line.key, { cost: event.target.value })}
                />
              </div>
              <button
                type="button"
                onClick={() => remove(line.key)}
                className="pb-2 text-red-300 hover:text-red-200"
                aria-label="Quitar fila"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={add} className="btn-secondary">
          <Plus className="h-4 w-4" />
          {addLabel}
        </button>
        <p className="text-sm text-slate-400">
          Subtotal: <span className="font-semibold text-slate-200">{formatMoney(subtotal)}</span>
        </p>
      </div>
    </section>
  );
}
