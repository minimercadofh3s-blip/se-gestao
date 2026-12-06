// Cria Fluxo: geração de caixa — meta semanal, apuração, caixa físico, resultado mensal e parâmetros.
import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function CriaFluxoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Cria Fluxo" sub="Geração de caixa: meta semanal, realizado e análise de desvios" />
      <SubAbas semMargemTopo abas={[
        ["/cria-fluxo", "Meta semanal", "chart"], ["/cria-fluxo/apuracao", "Apuração semanal", "check"],
        ["/cria-fluxo/caixa", "Caixa físico", "cash"], ["/cria-fluxo/mensal", "Plano do mês", "cal"], ["/cria-fluxo/meses", "Meses fechados", "list"],
        ["/cria-fluxo/parametros", "Parâmetros", "list"],
      ]} />
      {children}
    </>
  );
}
