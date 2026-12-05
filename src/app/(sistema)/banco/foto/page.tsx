// Banco › Fechamento por foto: o Claude lê os relatórios do caixa e preenche o fechamento do dia.
import { redirect } from "next/navigation";
import { FechamentoFoto } from "@/components/FechamentoFoto";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";

export default async function FechamentoPorFoto() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  return <div className="grid"><FechamentoFoto hoje={hojeISO()} /></div>;
}
