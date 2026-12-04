import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card p-8 text-center">
      <p className="font-medium">Página ou registro não encontrado.</p>
      <Link href="/" className="link mt-2 inline-block">Voltar à visão geral</Link>
    </div>
  );
}
