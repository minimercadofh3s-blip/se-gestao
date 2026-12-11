// Dinheiro da loja agora (gaveta + cofre): o dinheiro da abertura (Cria Fluxo › Parâmetros) + o dinheiro contado
// em cada fechamento depois dela − o que foi pago em dinheiro (Boletos com forma Dinheiro) − o que foi depositado no Itaú.
// A sangria NÃO é descontada: o dinheiro contado no fechamento já é o que ficou depois dela (o fechamento confere
// "sistema − sangria = contado"). Pela mesma razão, boleto com forma Sangria não desconta de novo.
// Para o Painel, separa a semana (de segunda até hoje): tinha antes + cada fechamento − o que saiu em dinheiro.
// Mesma conta no Painel, no Caixa da loja e no Cria Fluxo.
import { RETIRADA } from "@/lib/categorias";
import "server-only";
import { boletosDaLoja, fechamentosDaLoja } from "@/lib/dados";
import type { Fechamento } from "@/lib/fluxo";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { somarDias } from "@/lib/datas";
import { segundaDa } from "@/lib/capacidade";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type DinheiroLoja = {
  abertura: string; tinha: number; vendas: number; diasVenda: number; sangria: number;
  pagos: { dia: string; nome: string; valor: number }[]; pagoTotal: number; agora: number; semFech: string[];
  /** A semana do Painel: desde `semIni` (segunda, ou o dia depois da abertura). */
  semIni: string; tinhaAntes: number;
  fechSemana: { dia: string; dinheiro: number; sangria: number }[];
  pagosSemana: { dia: string; nome: string; valor: number }[]; saiuSemana: number;
  /** Depósitos do dinheiro da loja no Itaú (desde a abertura; os da semana à parte). */
  depositos: { id: string; dia: string; valor: number }[]; depositoTotal: number;
  /** Retiradas pessoais / pró-labore tiradas do dinheiro da loja (já estão em `pagos`). */
  retiradas: { id: string; dia: string; valor: number; dinheiro: boolean }[];
  depositosSemana: { id: string; dia: string; valor: number }[]; depositadoSemana: number;
};

/** `fech`: fechamentos já lidos (evita ler de novo), se cobrirem desde o dia seguinte à abertura. */
export async function dinheiroDaLoja(lojaId: string, hoje: string, fech?: Fechamento[]): Promise<DinheiroLoja | null> {
  const { cfg } = await configDaLoja(lojaId);
  if (!cfg?.abertura || cfg.caixaFisico == null) return null;
  const de = somarDias(cfg.abertura, 1);
  const cobre = fech && fech.length && fech.reduce((m, f) => (f.data < m ? f.data : m), fech[0].data) <= de;
  const supabase = await supabaseServidor();
  const [fs, bs, dep] = await Promise.all([
    cobre ? Promise.resolve(fech!) : fechamentosDaLoja(lojaId, de, hoje).catch(() => [] as Fechamento[]),
    boletosDaLoja(lojaId, de, hoje).catch(() => []),
    supabase.from("depositos").select("id, data, valor").eq("loja_id", lojaId).gte("data", de).lte("data", hoje),
  ]);
  // Sem a etapa 22 do banco a consulta dá erro: segue sem depósitos.
  const depositos = (dep.error ? [] : dep.data ?? []).map((d) => ({ id: String(d.id), dia: String(d.data), valor: Number(d.valor) })).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  const noPeriodo = fs.filter((f) => f.data >= de && f.data <= hoje);
  const pagos = bs.filter((b) => /^dinheiro/i.test(b.forma) && b.pagarEm >= de && b.pagarEm <= hoje)
    .map((b) => ({ dia: b.pagarEm, nome: b.fornecedor, valor: b.valor })).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  const r = (n: number) => Math.round(n * 100) / 100;
  const vendas = r(noPeriodo.reduce((s, f) => s + f.dinheiro, 0)), sangria = r(noPeriodo.reduce((s, f) => s + f.sangria, 0));
  const pagoTotal = r(pagos.reduce((s, b) => s + b.valor, 0));
  const semFech: string[] = [];
  for (let d = de; d < hoje; d = somarDias(d, 1)) if (!noPeriodo.some((f) => f.data === d)) semFech.push(d);
  // Semana: da segunda da semana de ontem (na segunda-feira, a semana passada inteira entra) até hoje.
  const seg = segundaDa(somarDias(hoje, -1));
  const semIni = seg > de ? seg : de;
  const antes = r(cfg.caixaFisico + noPeriodo.filter((f) => f.data < semIni).reduce((s, f) => s + f.dinheiro, 0)
    - pagos.filter((b) => b.dia < semIni).reduce((s, b) => s + b.valor, 0) - depositos.filter((d) => d.dia < semIni).reduce((s, d) => s + d.valor, 0));
  const fechSemana = noPeriodo.filter((f) => f.data >= semIni).sort((a, b) => (a.data < b.data ? -1 : 1))
    .map((f) => ({ dia: f.data, dinheiro: r(f.dinheiro), sangria: r(f.sangria) }));
  const pagosSemana = pagos.filter((b) => b.dia >= semIni);
  const saiuSemana = r(pagosSemana.reduce((s, b) => s + b.valor, 0));
  const depositoTotal = r(depositos.reduce((s, d) => s + d.valor, 0));
  const depositosSemana = depositos.filter((d) => d.dia >= semIni);
  const depositadoSemana = r(depositosSemana.reduce((s, d) => s + d.valor, 0));
  const retiradas = bs.filter((b) => b.fornecedor === RETIRADA && /^dinheiro/i.test(b.forma)).map((b) => ({ id: b.id, dia: b.pagarEm, valor: b.valor, dinheiro: true })).sort((a, b) => (a.dia < b.dia ? 1 : -1));
  return { retiradas, depositos, depositoTotal, depositosSemana, depositadoSemana, abertura: cfg.abertura, tinha: cfg.caixaFisico, vendas, diasVenda: noPeriodo.filter((f) => f.dinheiro > 0).length, sangria, pagos, pagoTotal,
    agora: r(cfg.caixaFisico + vendas - pagoTotal - depositoTotal), semFech, semIni, tinhaAntes: antes, fechSemana, pagosSemana, saiuSemana };
}
