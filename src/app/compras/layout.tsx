import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function ComprasLayout({ children }: LayoutProps<"/compras">) {
  return (
    <>
      <Titulo titulo="Compras" sub="Dezembro de 2026 · provisão pelo CMV de 70%" />
      <SubAbas semMargemTopo abas={[["/compras", "Notas lançadas", "list"], ["/compras/roteiro", "Roteiro de compras", "cal"], ["/compras/teto", "Teto da semana", "pct"]]} />
      {children}
    </>
  );
}
