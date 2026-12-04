/** Recriado a cada navegação: dá a entrada suave da página (desligada para quem prefere menos movimento). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
