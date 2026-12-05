// Vendas: fluxo de caixa do mês (como na planilha) e comparativo semanal.
import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function VendasLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Vendas" sub="Fechamento de cada dia, previsão e quanto ainda posso comprar" />
      <SubAbas semMargemTopo abas={[["/vendas", "Fluxo do mês", "swap"], ["/vendas/comparativo", "Comparativo semanal", "chart"], ["/vendas/fechamentos", "Fechamentos", "check"], ["/vendas/metas", "Metas", "pct"]]} />
      {children}
    </>
  );
}
