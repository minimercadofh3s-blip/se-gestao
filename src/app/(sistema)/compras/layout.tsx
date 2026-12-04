import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function ComprasLayout({ children }: LayoutProps<"/compras">) {
  return (
    <>
      <Titulo titulo="Compras" sub="Notas das planilhas de Compras · roteiro e teto da planilha Teto de Gasto · CMV de 70%" />
      <SubAbas semMargemTopo abas={[["/compras", "Notas do mês", "list"], ["/compras/roteiro", "Roteiro de compras", "cal"], ["/compras/teto", "Teto da semana", "pct"]]} />
      {children}
    </>
  );
}
