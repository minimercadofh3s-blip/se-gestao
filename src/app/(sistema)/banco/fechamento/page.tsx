// Banco › Fechamento Caixa: lançamento guiado do fechamento do dia, copiando das notinhas (sem IA, sem custo).
import { redirect } from "next/navigation";
import { FechamentoCaixa } from "@/components/FechamentoCaixa";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";

export default async function PaginaFechamentoCaixa() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  return <div className="grid"><FechamentoCaixa hoje={hojeISO()} /></div>;
}
