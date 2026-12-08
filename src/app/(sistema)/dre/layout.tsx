import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function DreLayout({ children }: LayoutProps<"/dre">) {
  return (
    <>
      <Titulo titulo="DRE e custos" sub="Resultado do mês e estrutura de custos" />
      <SubAbas semMargemTopo abas={[["/dre", "DRE", "list"], ["/dre/automatica", "DRE automática", "check"], ["/dre/fixos", "Custos fixos", "wallet"], ["/dre/custos-mes", "Custos por mês", "chart"]]} />
      {children}
    </>
  );
}
