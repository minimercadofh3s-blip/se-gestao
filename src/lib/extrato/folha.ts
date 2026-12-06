// Conferência da folha com o extrato: o que cada funcionário tinha a receber no mês × o que saiu da conta para ele.
// O salário do mês é pago até o 5º dia útil do mês seguinte; o adiantamento sai dentro do mês. Por isso o pagamento
// do mês M é o que saiu depois do 5º dia útil de M até o 5º dia útil de M+1.
import { proximosDiasUteis } from "../datas";
import { casa } from "./classificar";
import type { LancClass } from "./resumo";

export const quintoDiaUtil = (mes: string) => proximosDiasUteis(mes + "-01", 5)[4];
const mesSeguinte = (mes: string) => { const [a, m] = mes.split("-").map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`; };

/** Janela de pagamento da folha do mês (aaaa-mm): depois do 5º dia útil do mês até o 5º dia útil do mês seguinte. */
export function janelaDaFolha(mes: string): { de: string; ate: string } {
  const ini = quintoDiaUtil(mes);
  return { de: ini, ate: quintoDiaUtil(mesSeguinte(mes)) };
}

export type PagamentoFolha = { nome: string; pagamentos: { data: string; valor: number }[]; pago: number };

/** Pagamentos do extrato para cada pessoa da equipe na janela da folha do mês. */
export function pagosNaFolha(lancamentos: LancClass[], nomes: string[], mes: string): PagamentoFolha[] {
  const { de, ate } = janelaDaFolha(mes);
  const saidas = lancamentos.filter((l) => l.valor < 0 && l.data > de && l.data <= ate);
  return nomes.map((nome) => {
    const ls = saidas.filter((l) => casa(nome, l.nome)).map((l) => ({ data: l.data, valor: -l.valor })).sort((a, b) => (a.data < b.data ? -1 : 1));
    return { nome, pagamentos: ls, pago: Math.round(ls.reduce((s, x) => s + x.valor, 0) * 100) / 100 };
  });
}
