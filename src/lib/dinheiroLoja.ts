// Dinheiro da loja agora (gaveta + cofre): o dinheiro da abertura (Cria Fluxo › Parâmetros) + o dinheiro contado
// em cada fechamento depois dela − sangria − o que foi pago em dinheiro (Boletos com forma Dinheiro ou Sangria).
// Mesma conta no Painel, no Caixa da loja e no Cria Fluxo.
import "server-only";
import { boletosDaLoja, fechamentosDaLoja } from "@/lib/dados";
import type { Fechamento } from "@/lib/fluxo";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { somarDias } from "@/lib/datas";

export type DinheiroLoja = {
  abertura: string; tinha: number; vendas: number; diasVenda: number; sangria: number;
  pagos: { dia: string; nome: string; valor: number }[]; pagoTotal: number; agora: number; semFech: string[];
};

/** `fech`: fechamentos já lidos (evita ler de novo), se cobrirem desde o dia seguinte à abertura. */
export async function dinheiroDaLoja(lojaId: string, hoje: string, fech?: Fechamento[]): Promise<DinheiroLoja | null> {
  const { cfg } = await configDaLoja(lojaId);
  if (!cfg?.abertura || cfg.caixaFisico == null) return null;
  const de = somarDias(cfg.abertura, 1);
  const cobre = fech && fech.length && fech.reduce((m, f) => (f.data < m ? f.data : m), fech[0].data) <= de;
  const [fs, bs] = await Promise.all([
    cobre ? Promise.resolve(fech!) : fechamentosDaLoja(lojaId, de, hoje).catch(() => [] as Fechamento[]),
    boletosDaLoja(lojaId, de, hoje).catch(() => []),
  ]);
  const noPeriodo = fs.filter((f) => f.data >= de && f.data <= hoje);
  const pagos = bs.filter((b) => /^(dinheiro|sangria)/i.test(b.forma) && b.pagarEm >= de && b.pagarEm <= hoje)
    .map((b) => ({ dia: b.pagarEm, nome: b.fornecedor, valor: b.valor })).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  const r = (n: number) => Math.round(n * 100) / 100;
  const vendas = r(noPeriodo.reduce((s, f) => s + f.dinheiro, 0)), sangria = r(noPeriodo.reduce((s, f) => s + f.sangria, 0));
  const pagoTotal = r(pagos.reduce((s, b) => s + b.valor, 0));
  const semFech: string[] = [];
  for (let d = de; d < hoje; d = somarDias(d, 1)) if (!noPeriodo.some((f) => f.data === d)) semFech.push(d);
  return { abertura: cfg.abertura, tinha: cfg.caixaFisico, vendas, diasVenda: noPeriodo.filter((f) => f.dinheiro > 0).length, sangria, pagos, pagoTotal,
    agora: r(cfg.caixaFisico + vendas - sangria - pagoTotal), semFech };
}
