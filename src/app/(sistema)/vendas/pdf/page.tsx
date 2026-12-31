// Vendas › PDF dos fechamentos: o mês inteiro numa folha deitada, um dia por linha.
import { redirect } from "next/navigation";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { diasDoMes } from "@/lib/fluxo";
import { mesValido } from "@/lib/meses";
import { linhaDoDia } from "@/lib/fechamentosPdf";
import { logoDaLoja } from "@/lib/logos";
import { FechamentosPdfTela } from "@/components/FechamentosPdfTela";

export default async function PdfFechamentos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  const atual = hoje.slice(0, 7);
  const mes = mesValido((await searchParams).mes, atual);
  const dias = diasDoMes(mes);
  const fech = await fechamentosDaLoja(sessao.loja.id, dias[0], dias[dias.length - 1]).catch(() => []);
  const porDia = new Map(fech.map((f) => [f.data, f]));
  // Dias que ainda não chegaram ficam fora; os passados sem fechamento aparecem como "sem fechamento"
  const linhas = dias.filter((d) => d <= hoje).map((d) => linhaDoDia(d, porDia.get(d)));
  return <FechamentosPdfTela mes={mes} atual={atual} linhas={linhas} loja={sessao.loja.nome} logo={logoDaLoja(sessao.loja.cnpj)} />;
}
