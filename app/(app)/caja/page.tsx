import { one, query } from '@/lib/db';
import { canRegisterSales } from '@/lib/permissions';
import { requireModule } from '@/lib/nav';
import { CURRENCIES, PAYMENT_METHODS } from '@/lib/constants';
import { formatDateTime, formatMoney } from '@/lib/format';
import PageHeader, { EmptyState, Flash, StatCard } from '@/components/ui';
import SubmitButton from '@/components/SubmitButton';
import { closeCash, openCash, registerSale } from '@/app/actions/cash';
import type { FlashParams } from '@/lib/flash';

type Session = {
  id: number;
  opening_amount: number;
  closing_amount: number | null;
  status: string;
  opened_at: string;
  closed_at: string | null;
};

type SaleRow = {
  id: number;
  client_name: string;
  ci_ruc: string;
  description: string;
  amount: number;
  currency: string;
  payment_method: string;
  stock_item_id: number | null;
  created_by: string;
  created_at: string;
};

type PaymentRow = {
  id: number;
  client_name: string;
  amount: number;
  payment_method: string;
  currency: string;
  created_by: string;
  created_at: string;
};

type TodayTotals = {
  sales: number;
  cash_sales: number;
  jobs_cash: number;
  /** Mano de obra y otros servicios de los trabajos en efectivo de hoy. */
  jobs_labor: number;
  jobs_other: number;
  debt_cash: number;
  debt_total: number;
  sales_count: number;
};

type StockOption = { id: number; product_name: string; quantity: number; price: number };

type MethodTotal = { method: string; total: number; count: number };

/** Suma los montos agrupados por método en un mapa por condición. */
function byMethod(rows: MethodTotal[]): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, row) => {
    acc[row.method] = (acc[row.method] ?? 0) + Number(row.total);
    return acc;
  }, {});
}

export default async function CashPage({
  searchParams,
}: {
  searchParams: Promise<FlashParams>;
}) {
  const user = await requireModule('/caja');
  const { msg, err } = await searchParams;
  const scope = user.role === 'admin' ? null : user.username;
  const showSalesForm = canRegisterSales(user);

  const session = await one<Session>(
    `SELECT id, opening_amount, closing_amount, status, opened_at, closed_at
     FROM cash_sessions WHERE owner_username = $1 AND unit_id = $2 AND status = 'open'
     ORDER BY opened_at DESC LIMIT 1`,
    [user.username, user.unit],
  );

  const totals = await one<TodayTotals>(
    `SELECT
       COALESCE((SELECT sum(amount) FROM sales
                 WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
                   AND ($1::text IS NULL OR created_by = $1)), 0) AS sales,
       COALESCE((SELECT sum(amount) FROM sales
                 WHERE unit_id = $2 AND created_at >= date_trunc('day', now()) AND payment_method = 'Efectivo'
                   AND ($1::text IS NULL OR created_by = $1)), 0) AS cash_sales,
       COALESCE((SELECT sum(total) FROM jobs
                 WHERE unit_id = $2 AND service_date = current_date AND payment_condition = 'EFECTIVO'
                   AND ($1::text IS NULL OR created_by = $1)), 0) AS jobs_cash,
       COALESCE((SELECT sum(i.quantity * i.unit_price) FROM job_items i
                 JOIN jobs j ON j.id = i.job_id
                 WHERE j.unit_id = $2 AND j.service_date = current_date
                   AND j.payment_condition = 'EFECTIVO' AND i.kind = 'labor'
                   AND ($1::text IS NULL OR j.created_by = $1)), 0) AS jobs_labor,
       COALESCE((SELECT sum(i.quantity * i.unit_price) FROM job_items i
                 JOIN jobs j ON j.id = i.job_id
                 WHERE j.unit_id = $2 AND j.service_date = current_date
                   AND j.payment_condition = 'EFECTIVO' AND i.kind = 'other'
                   AND ($1::text IS NULL OR j.created_by = $1)), 0) AS jobs_other,
       COALESCE((SELECT sum(amount) FROM debt_payments
                 WHERE unit_id = $2 AND created_at >= date_trunc('day', now()) AND payment_method = 'Efectivo'
                   AND ($1::text IS NULL OR created_by = $1)), 0) AS debt_cash,
       COALESCE((SELECT sum(amount) FROM debt_payments
                 WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
                   AND ($1::text IS NULL OR created_by = $1)), 0) AS debt_total,
       (SELECT count(*)::int FROM sales
        WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
          AND ($1::text IS NULL OR created_by = $1)) AS sales_count`,
    [scope, user.unit],
  );

  // Ingresos de hoy agrupados por método: ventas, trabajos y cobros de deuda.
  const todayMethods = await query<MethodTotal>(
    `SELECT method, sum(amount) AS total, count(*)::int AS count
     FROM (
       SELECT upper(payment_method) AS method, amount FROM sales
       WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
         AND ($1::text IS NULL OR created_by = $1)
       UNION ALL
       SELECT payment_condition, total FROM jobs
       WHERE unit_id = $2 AND service_date = current_date
         AND ($1::text IS NULL OR created_by = $1)
       UNION ALL
       SELECT upper(payment_method), amount FROM debt_payments
       WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
         AND ($1::text IS NULL OR created_by = $1)
     ) movements
     GROUP BY method`,
    [scope, user.unit],
  );

  // Desglose del turno abierto, para el arqueo al cerrar la caja.
  const sessionMethods = session
    ? await query<MethodTotal>(
        `SELECT method, sum(amount) AS total, count(*)::int AS count
         FROM (
           SELECT upper(payment_method) AS method, amount FROM sales
           WHERE unit_id = $1 AND created_by = $2 AND created_at >= $3
           UNION ALL
           SELECT payment_condition, total FROM jobs
           WHERE unit_id = $1 AND created_by = $2 AND created_at >= $3
             AND payment_condition <> 'DEUDA'
           UNION ALL
           SELECT upper(payment_method), amount FROM debt_payments
           WHERE unit_id = $1 AND created_by = $2 AND created_at >= $3
         ) movements
         GROUP BY method`,
        [user.unit, user.username, session.opened_at],
      )
    : [];

  const today = byMethod(todayMethods);
  const turn = byMethod(sessionMethods);

  const sales = await query<SaleRow>(
    `SELECT id, client_name, ci_ruc, description, amount, currency, payment_method,
            stock_item_id, created_by, created_at
     FROM sales
     WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
       AND ($1::text IS NULL OR created_by = $1)
     ORDER BY created_at DESC, id DESC`,
    [scope, user.unit],
  );

  const payments = await query<PaymentRow>(
    `SELECT id, client_name, amount, payment_method, currency, created_by, created_at
     FROM debt_payments
     WHERE unit_id = $2 AND created_at >= date_trunc('day', now())
       AND ($1::text IS NULL OR created_by = $1)
     ORDER BY created_at DESC, id DESC`,
    [scope, user.unit],
  );

  const sessions = await query<Session>(
    `SELECT id, opening_amount, closing_amount, status, opened_at, closed_at
     FROM cash_sessions WHERE owner_username = $1 AND unit_id = $2
     ORDER BY opened_at DESC LIMIT 10`,
    [user.username, user.unit],
  );

  const stock = await query<StockOption>(
    `SELECT id, product_name, quantity, price FROM stock_items
     WHERE unit_id = $1 AND section = 'general' AND quantity > 0 ORDER BY product_name`,
    [user.unit],
  );

  const cashIn = Number(totals?.cash_sales ?? 0) + Number(totals?.jobs_cash ?? 0) + Number(totals?.debt_cash ?? 0);
  const grandTotal = Number(totals?.sales ?? 0) + Number(totals?.jobs_cash ?? 0) + Number(totals?.debt_total ?? 0);

  return (
    <div>
      <PageHeader
        title="Caja y Ventas"
        subtitle={scope ? 'Movimientos del día de tu operador' : 'Vista consolidada de todos los operadores'}
      />
      <Flash success={msg} error={err} />

      <section className="mb-5">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Ingresos de hoy por método de pago
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Total efectivo"
            value={formatMoney(today.EFECTIVO ?? 0)}
            tone="green"
            hint="Ventas, trabajos y cobros"
          />
          <StatCard
            label="Total transferencia"
            value={formatMoney(today.TRANSFERENCIA ?? 0)}
            tone="blue"
          />
          <StatCard label="Total QR" value={formatMoney(today.QR ?? 0)} tone="blue" />
          <StatCard
            label="Total deuda / cuenta corriente"
            value={formatMoney(today.DEUDA ?? 0)}
            tone="amber"
            hint="Facturado a crédito hoy"
          />
        </div>
      </section>

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Ventas hoy" value={formatMoney(totals?.sales ?? 0)} tone="amber" hint={`${totals?.sales_count ?? 0} ventas`} />
        <StatCard
          label="Trabajos efectivo"
          value={formatMoney(totals?.jobs_cash ?? 0)}
          tone="green"
          hint={`Mano de obra ${formatMoney(totals?.jobs_labor ?? 0)} · Otros ${formatMoney(totals?.jobs_other ?? 0)}`}
        />
        <StatCard label="Cobros de deuda" value={formatMoney(totals?.debt_total ?? 0)} tone="blue" />
        <StatCard label="Ingresos del día" value={formatMoney(grandTotal)} tone="red" hint="Total operativo" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={showSalesForm ? 'card' : 'card lg:col-span-3'}>
          <h2 className="card-title">Estado de caja · {user.username}</h2>
          {session ? (
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-emerald-300">● Caja abierta</p>
              <p className="text-slate-400">Apertura: {formatDateTime(session.opened_at)}</p>
              <div className="flex justify-between">
                <span className="text-slate-400">Monto inicial</span>
                <span className="font-semibold">{formatMoney(session.opening_amount)}</span>
              </div>
              <p className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Recaudado en el turno por método
              </p>
              <div className="flex justify-between">
                <span className="text-slate-400">Efectivo</span>
                <span className="font-semibold text-emerald-300">{formatMoney(turn.EFECTIVO ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Transferencia</span>
                <span className="font-semibold text-blue-300">{formatMoney(turn.TRANSFERENCIA ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">QR</span>
                <span className="font-semibold text-blue-300">{formatMoney(turn.QR ?? 0)}</span>
              </div>
              <div className="flex justify-between border-t border-surface/60 pt-2">
                <span className="text-slate-400">Total recaudado</span>
                <span className="font-semibold text-slate-200">
                  {formatMoney(
                    (turn.EFECTIVO ?? 0) + (turn.TRANSFERENCIA ?? 0) + (turn.QR ?? 0),
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-300">Efectivo esperado en caja</span>
                <span className="font-bold text-accent">
                  {formatMoney(Number(session.opening_amount) + cashIn)}
                </span>
              </div>
              <form action={closeCash} className="pt-2">
                <SubmitButton className="btn-danger w-full" pendingLabel="Cerrando…">
                  Cerrar caja
                </SubmitButton>
              </form>
            </div>
          ) : (
            <form action={openCash} className="space-y-3">
              <p className="text-sm text-slate-400">No hay una caja abierta.</p>
              <div>
                <label className="label" htmlFor="opening_amount">
                  Monto inicial
                </label>
                <input
                  id="opening_amount"
                  name="opening_amount"
                  type="number"
                  min="0"
                  step="any"
                  defaultValue="0"
                  className="input"
                />
              </div>
              <SubmitButton className="btn-primary w-full" pendingLabel="Abriendo…">
                Abrir caja
              </SubmitButton>
            </form>
          )}
        </section>

        {showSalesForm ? (
        <section className="card lg:col-span-2">
          <h2 className="card-title">Registrar venta</h2>
          <form action={registerSale} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                Cliente *
              </label>
              <input id="name" name="name" className="input" required />
            </div>
            <div>
              <label className="label" htmlFor="ci_ruc">
                CI / RUC
              </label>
              <input id="ci_ruc" name="ci_ruc" className="input" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="description">
                Descripción
              </label>
              <input id="description" name="description" className="input" placeholder="Venta general" />
            </div>
            <div>
              <label className="label" htmlFor="amount">
                Monto *
              </label>
              <input id="amount" name="amount" type="number" min="0" step="any" className="input" required />
            </div>
            <div>
              <label className="label" htmlFor="currency">
                Moneda
              </label>
              <select id="currency" name="currency" className="input">
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="payment_method">
                Forma de pago
              </label>
              <select id="payment_method" name="payment_method" className="input">
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="stock_item_id">
                Descontar artículo del stock (1 unidad)
              </label>
              <select id="stock_item_id" name="stock_item_id" className="input">
                <option value="">No descontar</option>
                {stock.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.product_name} · {item.quantity} disp.
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton className="btn-primary sm:col-span-2 sm:w-fit" pendingLabel="Registrando…">
              Registrar venta
            </SubmitButton>
          </form>
        </section>
        ) : null}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="card-title">Ventas de hoy</h2>
          {sales.length === 0 ? (
            <EmptyState message="Sin ventas registradas hoy" />
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Cliente</th>
                  <th>Descripción</th>
                  <th>Pago</th>
                  {scope ? null : <th>Operador</th>}
                  <th className="text-right">Monto</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td className="whitespace-nowrap text-slate-500">{formatDateTime(sale.created_at)}</td>
                    <td className="text-slate-200">{sale.client_name}</td>
                    <td className="max-w-[14rem] truncate text-slate-400">{sale.description}</td>
                    <td className="text-slate-400">{sale.payment_method}</td>
                    {scope ? null : <td className="text-slate-500">{sale.created_by}</td>}
                    <td className="text-right font-semibold text-amber-300">
                      {formatMoney(sale.amount, sale.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card overflow-x-auto">
          <h2 className="card-title">Cobros de deuda de hoy</h2>
          {payments.length === 0 ? (
            <EmptyState message="Sin cobros registrados hoy" />
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Cliente</th>
                  <th>Método</th>
                  {scope ? null : <th>Operador</th>}
                  <th className="text-right">Monto</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="whitespace-nowrap text-slate-500">{formatDateTime(payment.created_at)}</td>
                    <td className="text-slate-200">{payment.client_name}</td>
                    <td className="text-slate-400">{payment.payment_method}</td>
                    {scope ? null : <td className="text-slate-500">{payment.created_by}</td>}
                    <td className="text-right font-semibold text-emerald-300">
                      {formatMoney(payment.amount, payment.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="card mt-5 overflow-x-auto">
        <h2 className="card-title">Historial de cajas</h2>
        {sessions.length === 0 ? (
          <EmptyState message="Sin cajas registradas" />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Apertura</th>
                <th>Cierre</th>
                <th>Inicial</th>
                <th>Final</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap text-slate-400">{formatDateTime(item.opened_at)}</td>
                  <td className="whitespace-nowrap text-slate-400">{formatDateTime(item.closed_at)}</td>
                  <td className="text-slate-300">{formatMoney(item.opening_amount)}</td>
                  <td className="font-semibold text-slate-200">
                    {item.closing_amount === null ? '-' : formatMoney(item.closing_amount)}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        item.status === 'open'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-500/15 text-slate-300'
                      }`}
                    >
                      {item.status === 'open' ? 'Abierta' : 'Cerrada'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
