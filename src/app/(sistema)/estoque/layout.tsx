// Estoque: estoque parado (Relatórios e Painel) e inventário rotativo.
import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function EstoqueLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Estoque" sub="O que está parado e a contagem do inventário" />
      <SubAbas semMargemTopo abas={[["/estoque", "Estoque parado", "box"], ["/estoque/inventario", "Inventário rotativo", "list"], ["/estoque/negativos", "Itens negativos", "alert"], ["/estoque/balanco", "Balanço", "check"]]} />
      {children}
    </>
  );
}
