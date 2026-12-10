// Banco › Crédito a receber: crédito e vale que estão na Cielo (só entram no Itaú quando a loja antecipa).
import { redirect } from "next/navigation";
import { CreditoTela } from "@/components/CreditoTela";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { creditoAReceber } from "@/lib/contaEmpresa";

export default async function CreditoAReceber() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  return <CreditoTela c={await creditoAReceber(sessao.loja.id, hoje)} hoje={hoje} />;
}
