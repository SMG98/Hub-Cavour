/** Esqueleto exibido enquanto a próxima página carrega. */
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="animate-enter-soft">
      <div className="skeleton h-3 w-24" />
      <div className="skeleton mt-3 h-9 w-64" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-24" />
        ))}
      </div>
      <div className="skeleton mt-8 h-64" />
    </div>
  );
}
