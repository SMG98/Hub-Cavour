import Link from "next/link";
import { formatDateBR, formatMonthBR, shiftMonth } from "@/lib/dates";

/** Seleção de período por mês (padrão) ou intervalo livre, via parâmetros de URL. */
export function PeriodPicker({
  basePath,
  period,
  extra = {},
}: {
  basePath: string;
  period: { start: string; end: string; month: string | null };
  extra?: Record<string, string | undefined>;
}) {
  const qs = (p: Record<string, string>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...extra, ...p })) if (v) sp.set(k, v);
    return `${basePath}?${sp.toString()}`;
  };
  const month = period.month;
  return (
    <div className="card mb-6 flex flex-col gap-3 p-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex items-center gap-2">
        {month ? (
          <>
            <Link href={qs({ mes: shiftMonth(month, -1) })} className="btn btn-secondary btn-sm" aria-label="Mês anterior">
              ←
            </Link>
            <span className="min-w-36 text-center font-medium capitalize">{formatMonthBR(month)}</span>
            <Link href={qs({ mes: shiftMonth(month, 1) })} className="btn btn-secondary btn-sm" aria-label="Próximo mês">
              →
            </Link>
          </>
        ) : (
          <span className="font-medium">
            {formatDateBR(period.start)} a {formatDateBR(period.end)}
          </span>
        )}
      </div>
      <form method="get" action={basePath} className="flex flex-wrap items-end gap-2">
        {Object.entries(extra).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <div>
          <label className="label text-xs" htmlFor="pp-de">De</label>
          <input id="pp-de" type="date" name="de" defaultValue={period.start} className="input py-1" />
        </div>
        <div>
          <label className="label text-xs" htmlFor="pp-ate">Até</label>
          <input id="pp-ate" type="date" name="ate" defaultValue={period.end} className="input py-1" />
        </div>
        <button className="btn btn-secondary">Aplicar</button>
        {!month && (
          <Link href={basePath} className="btn btn-ghost">
            Mês atual
          </Link>
        )}
      </form>
    </div>
  );
}
