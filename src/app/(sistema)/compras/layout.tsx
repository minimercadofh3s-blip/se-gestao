import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function ComprasLayout({ children }: LayoutProps<"/compras">) {
  return (
    <>
      <Titulo titulo="Compras" sub="Semana de compras, fornecedores, roteiro e teto · planilhas de Compras e Teto de Gasto" />
      <SubAbas semMargemTopo abas={[["/compras", "Semana", "cal"], ["/compras/notas", "Notas fiscais", "check"], ["/compras/fornecedores", "Fornecedores", "users"], ["/compras/roteiro", "Roteiro", "list"], ["/compras/teto", "Teto da semana", "pct"], ["/compras/mes", "Mês e provisão", "wallet"]]} />
      {children}
    </>
  );
}
