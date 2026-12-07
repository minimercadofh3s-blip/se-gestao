import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function ConfigLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Configurações" sub="Aparência, nome, senha e o manual da plataforma" />
      <SubAbas semMargemTopo abas={[["/configuracoes", "Configurações", "list"], ["/configuracoes/manual", "Manual", "check"]]} />
      {children}
    </>
  );
}
