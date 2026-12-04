import Link from "next/link";

export function QuickActions() {
  return (
    <>
      <Link href="/financeiro/fluxo-de-caixa/novo?tipo=entrada" className="btn btn-primary">+ Nova entrada</Link>
      <Link href="/financeiro/fluxo-de-caixa/novo?tipo=despesa" className="btn btn-secondary">+ Nova despesa</Link>
      <Link href="/financeiro/fluxo-de-caixa/novo?tipo=pro_labore" className="btn btn-secondary">Registrar pró-labore</Link>
    </>
  );
}
