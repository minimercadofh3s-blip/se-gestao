// Painel: a tela. Os números vêm de src/lib/painelDados.tsx (o mesmo cálculo serve o SE Gestão no WhatsApp).
import { redirect } from "next/navigation";
import { apelidoAtual } from "@/lib/apelido";
import { PainelTela } from "@/components/painel/PainelTela";
import { lojaAtual } from "@/lib/dados";
import { dadosDoPainel } from "@/lib/painelDados";

export default async function Painel() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const [apelido, d] = await Promise.all([apelidoAtual(), dadosDoPainel(sessao.loja)]);
  return <PainelTela {...d.props} apelido={apelido} />;
}
