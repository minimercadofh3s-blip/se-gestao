// Margem e preços: margem real diária, alertas de produto e curva ABC (planilha Relatórios e Painel).
import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function MargemLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Margem e preços" sub="Margem real calculada só com itens de custo confiável" />
      <SubAbas semMargemTopo abas={[["/margem", "Margem diária", "pct"], ["/margem/alertas", "Alertas de produto", "alert"], ["/margem/abc", "Curva ABC", "list"]]} />
      {children}
    </>
  );
}
