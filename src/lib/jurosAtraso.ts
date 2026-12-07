// Boletos pagos com atraso: casa cada boleto com o "BOLETO PAGO" do extrato do Itaú e separa o que foi pago A MAIS.
// Contabilmente: o valor do boleto é a compra (custo da mercadoria / fornecedor); o que passa disso são juros e multa
// de mora, uma DESPESA FINANCEIRA (DRE, linha 10). Pelo regime de competência, os juros correm a cada dia de atraso,
// então o valor é repartido entre os meses pelos dias de atraso de cada mês. No caixa (DCC), sai no dia em que foi pago.
import { supabaseServidor } from "./supabase/servidor";
import { casa, nomeDo } from "./extrato/classificar";
import { proximoDiaUtil, somarDias } from "./datas";

export type LancBoleto = { chave: string; data: string; valor: number; nome: string };
export type BoletoBase = { id: string; fornecedor: string; documento?: string; valor: number; vencimento: string; pagarEm: string };
export type Casamento = { chave: string; data: string; pago: number; juros: number; dias: number };

const dif = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
/** Quanto de juros + multa é aceitável para um atraso de N dias: multa de até 2% + juros de até 0,4% ao dia (folga para a tarifa). */
const tetoJuros = (valor: number, dias: number) => Math.min(valor * 0.25, valor * (0.02 + 0.004 * dias) + 5);

/**
 * Casa boletos com os "BOLETO PAGO" do extrato. Cada lançamento dá baixa em um boleto só.
 * 1º: mesmo valor (de 7 dias antes do vencimento a 15 dias depois do pagamento).
 * 2º: pago DEPOIS do dia de pagar e com valor um pouco maior (juros e multa), dentro de 60 dias.
 *     Para não confundir com outro boleto, exige o nome do fornecedor no extrato (ou, se o extrato vem sem nome, um único candidato).
 */
export function casarComExtrato(boletos: BoletoBase[], lancamentos: LancBoleto[], usados = new Set<string>()): Map<string, Casamento> {
  const out = new Map<string, Casamento>();
  const ordem = [...boletos].sort((x, y) => (x.vencimento < y.vencimento ? -1 : x.vencimento > y.vencimento ? 1 : 0));
  for (const b of ordem) {
    const cand = lancamentos.filter((l) => !usados.has(l.chave) && Math.abs(l.valor - b.valor) < 0.01 && l.data >= somarDias(b.vencimento, -7) && l.data <= somarDias(b.pagarEm, 15));
    if (!cand.length) continue;
    const dist = (l: LancBoleto) => Math.abs(dif(l.data, b.pagarEm));
    const m = cand.sort((x, y) => Number(casa(b.fornecedor, y.nome)) - Number(casa(b.fornecedor, x.nome)) || dist(x) - dist(y))[0];
    usados.add(m.chave);
    out.set(b.id, { chave: m.chave, data: m.data, pago: m.valor, juros: 0, dias: m.data > b.pagarEm ? dif(m.data, b.vencimento) : 0 });
  }
  for (const b of ordem) {
    if (out.has(b.id)) continue;
    const cand = lancamentos.filter((l) => {
      if (usados.has(l.chave) || l.data <= b.pagarEm || l.data > somarDias(b.pagarEm, 60)) return false;
      const j = l.valor - b.valor;
      return j >= 0.01 && j <= tetoJuros(b.valor, dif(l.data, b.vencimento));
    });
    if (!cand.length) continue;
    const doFornecedor = cand.filter((l) => casa(b.fornecedor, l.nome));
    const semNome = cand.filter((l) => l.nome.length < 3);
    const lista = doFornecedor.length ? doFornecedor : semNome.length === 1 && cand.length === 1 ? semNome : [];
    if (!lista.length) continue;
    const m = lista.sort((x, y) => x.valor - y.valor || (x.data < y.data ? -1 : 1))[0];
    usados.add(m.chave);
    out.set(b.id, { chave: m.chave, data: m.data, pago: m.valor, juros: Math.round((m.valor - b.valor) * 100) / 100, dias: dif(m.data, b.vencimento) });
  }
  return out;
}

/** Reparte os juros pelos meses do atraso (competência): cada dia de atraso carrega a mesma parte. */
export function jurosPorCompetencia(juros: number, vencimento: string, pagoEm: string): Record<string, number> {
  const dias = Math.max(1, dif(pagoEm, vencimento));
  const out: Record<string, number> = {};
  for (let k = 1; k <= dias; k++) {
    const mes = somarDias(vencimento, k).slice(0, 7);
    out[mes] = (out[mes] ?? 0) + juros / dias;
  }
  for (const m of Object.keys(out)) out[m] = Math.round(out[m] * 100) / 100;
  // Arredondamento: a sobra de centavos fica no mês do pagamento
  const resto = Math.round((juros - Object.values(out).reduce((a, v) => a + v, 0)) * 100) / 100;
  if (resto) out[pagoEm.slice(0, 7)] = Math.round(((out[pagoEm.slice(0, 7)] ?? 0) + resto) * 100) / 100;
  return out;
}

export type Atraso = {
  id: string; fornecedor: string; documento: string; vencimento: string; pagarEm: string; pagoEm: string;
  dias: number; valor: number; pago: number; juros: number;
  /** Juros de cada mês pelo regime de competência (aaaa-mm → R$). */
  competencia: Record<string, number>;
};
export type ResumoMes = { mes: string; competencia: number; caixa: number; qtd: number; semJuros: number; diasMedio: number };

/** Boletos pagos com atraso no período (pela data do extrato), com os juros e multa de cada um. */
export async function atrasosDaLoja(lojaId: string, de: string, ate: string): Promise<{ lista: Atraso[]; meses: ResumoMes[] }> {
  const supabase = await supabaseServidor();
  const [{ data: bol, error: e1 }, { data: ext, error: e2 }] = await Promise.all([
    supabase.from("boletos").select("id, vencimento, pagar_em, fornecedor, documento, valor, forma").eq("loja_id", lojaId)
      .gte("vencimento", somarDias(de, -60)).lte("vencimento", ate),
    supabase.from("extrato_lancamentos").select("chave, data, valor, descricao").eq("loja_id", lojaId)
      .lt("valor", 0).ilike("descricao", "%BOLETO%").gte("data", somarDias(de, -47)).lte("data", somarDias(ate, 15)),
  ]);
  if (e1 || e2) return { lista: [], meses: [] };
  type L = { id: string; vencimento: string; pagar_em?: string | null; fornecedor: string; documento: string | null; valor: number; forma: string };
  const bols: BoletoBase[] = ((bol ?? []) as L[])
    .filter((b) => !/dinheiro|sangria|cart/i.test(b.forma ?? ""))
    .map((b) => ({ id: b.id, fornecedor: b.fornecedor, documento: b.documento ?? "", valor: Number(b.valor), vencimento: b.vencimento, pagarEm: b.pagar_em ?? proximoDiaUtil(b.vencimento) }));
  const lanc = ((ext ?? []) as { chave: string; data: string; valor: number; descricao: string }[]).map((l) => ({ chave: l.chave, data: l.data, valor: -Number(l.valor), nome: nomeDo(l.descricao) }));
  const casados = casarComExtrato(bols, lanc);
  const lista: Atraso[] = [];
  for (const b of bols) {
    const c = casados.get(b.id);
    if (!c || c.data <= b.pagarEm || c.data < de || c.data > ate) continue;
    lista.push({ id: b.id, fornecedor: b.fornecedor, documento: b.documento ?? "", vencimento: b.vencimento, pagarEm: b.pagarEm, pagoEm: c.data, dias: c.dias, valor: b.valor, pago: c.pago, juros: c.juros,
      competencia: c.juros > 0 ? jurosPorCompetencia(c.juros, b.vencimento, c.data) : {} });
  }
  lista.sort((a, b) => (a.pagoEm < b.pagoEm ? 1 : -1));
  return { lista, meses: resumirPorMes(lista) };
}

export function resumirPorMes(lista: Atraso[]): ResumoMes[] {
  const m = new Map<string, ResumoMes & { somaDias: number }>();
  const pega = (mes: string) => m.get(mes) ?? (m.set(mes, { mes, competencia: 0, caixa: 0, qtd: 0, semJuros: 0, diasMedio: 0, somaDias: 0 }), m.get(mes)!);
  for (const a of lista) {
    const p = pega(a.pagoEm.slice(0, 7));
    p.caixa += a.juros; p.qtd++; p.somaDias += a.dias; if (!a.juros) p.semJuros++;
    for (const [mes, v] of Object.entries(a.competencia)) pega(mes).competencia += v;
  }
  return [...m.values()].map(({ somaDias, ...r }) => ({ ...r, competencia: Math.round(r.competencia * 100) / 100, caixa: Math.round(r.caixa * 100) / 100, diasMedio: r.qtd ? Math.round(somaDias / r.qtd) : 0 }))
    .sort((a, b) => (a.mes < b.mes ? 1 : -1));
}
