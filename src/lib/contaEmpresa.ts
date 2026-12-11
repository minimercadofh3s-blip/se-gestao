import "server-only";
import { cache } from "react";
// Conta da empresa (Itaú): o saldo provisionado e a conferência com o saldo que você informa.
// Regra (a do dono): parte do último saldo informado (de manhã) e
//   + Pix das vendas: cai na hora, a partir do dia do saldo (entra quando o fechamento do dia é lançado);
//   + débito (D+1 útil) e crédito/vale (D+30 útil) que caem DEPOIS do dia do saldo (o que cai no próprio dia já estava lá de manhã);
//   − boletos e Pix pagos pela conta depois do saldo (no próprio dia, só o que foi lançado como pago depois de você digitar o saldo).
// Conferência: quando chega um saldo novo, o site faz a mesma conta a partir do saldo anterior e mostra a diferença.
// Nada é ajustado sozinho: a diferença vira pergunta no checklist.
import { boletosDaLoja, fechamentosDaLoja, type Boleto } from "@/lib/dados";
import type { Fechamento } from "@/lib/fluxo";
import { proximoDiaUtil, somarDias } from "@/lib/datas";
import { segundaDa } from "@/lib/capacidade";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { debitoLiquido, folgaCartoes } from "@/lib/taxasCartao";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Débito e crédito/vale já sem a taxa da maquininha; `taxa` = quanto a maquininha ficou. */
export type Entradas = { pix: number; debito: number; creditoVale: number; taxa: number; total: number; diasPix: string[]; /** Líquido de antecipação do crédito que caiu. */ antecipacao: number; /** Dinheiro da loja depositado no Itaú. */ deposito: number };
export type Antecipacao = { id: string; data: string; bruto: number; liquido: number; taxaPct: number; em: number };
export type PagoConta = { dia: string; nome: string; forma: string; valor: number };
export type Conferencia = {
  de: string; saldoDe: number; para: string; entrou: Entradas; pagos: PagoConta[]; pago: number; previsto: number; informado: number;
  diferenca: number; tolerancia: number; bateu: boolean;
  /** Dias entre os dois saldos ainda sem fechamento: sem eles a conta não fecha (não vira pergunta). */
  faltaFech: string[];
};
export type ContaEmpresa = {
  data: string; saldo: number; entrou: Entradas; pagos: PagoConta[]; pago: number; agora: number;
  /** Boletos e Pix ainda em aberto que saem pela conta: atrasados e de hoje até domingo. */
  aPagar: { dia: string; nome: string; valor: number }[];
  /** Dias desde o saldo que ainda não têm fechamento (o Pix deles ainda não entrou). */
  semFech: string[];
  /** Crédito e vale vendidos que ainda estão na Cielo (bruto, sem o que já foi antecipado): disponível para antecipar. */
  naCielo: number;
  /** Antecipações do crédito dos últimos 30 dias (para mostrar e desfazer). */
  antecipacoes: Antecipacao[];
  /** Retiradas para uso pessoal lançadas no Painel (saem da conta, não entram na DRE). */
  retiradas: { id: string; dia: string; valor: number }[];
  /** Próximo dia útil: o que já se sabe que cai do cartão (débito e crédito/vale de fechamentos já lançados). */
  amanha: { dia: string; entra: Entradas; hojeSemFech: boolean };
  conf: Conferencia | null;
};

/** Pix de [de, ate] (dias com fechamento) + débito que cai em (de, ate]. Crédito e vale ficam na Cielo (só a antecipação entra). */
export function entradasDasVendas(fech: Fechamento[], de: string, ate: string, pixAte: string): Entradas {
  let pix = 0, debito = 0, bruto = 0;
  const creditoVale = 0;
  const diasPix: string[] = [];
  for (const f of fech) {
    if (f.data >= de && f.data <= pixAte && f.pix) { pix += f.pix; diasPix.push(f.data); }
    const deb = proximoDiaUtil(somarDias(f.data, 1));
    if (deb > de && deb <= ate) { debito += debitoLiquido(f.debito); bruto += f.debito; }
    // Crédito e vale NÃO caem no Itaú: ficam na Cielo até a loja antecipar (a antecipação entra à parte).
  }
  return { pix: r2(pix), debito: r2(debito), creditoVale: r2(creditoVale), taxa: r2(bruto - debito - creditoVale), total: r2(pix + debito + creditoVale), diasPix, antecipacao: 0, deposito: 0 };
}

/** O crédito antecipado não cai mais 30 dias depois: cada antecipação consome o crédito (bruto) das vendas
 *  anteriores a ela que ainda iam cair, do mais próximo para o mais distante. */
export function tirarAntecipado(fech: Fechamento[], antecs: { data: string; bruto: number }[]): Fechamento[] {
  const fs = fech.map((f) => ({ ...f })).sort((a, b) => (a.data < b.data ? -1 : 1));
  for (const a of [...antecs].sort((x, y) => (x.data < y.data ? -1 : 1))) {
    let resta = a.bruto;
    for (const f of fs) {
      if (resta <= 0) break;
      if (f.data >= a.data || !(f.credito + f.alimentacao) || proximoDiaUtil(somarDias(f.data, 30)) <= a.data) continue;
      const t = Math.min(f.credito, resta);
      f.credito = r2(f.credito - t); resta = r2(resta - t);
      const v = Math.min(f.alimentacao, resta);
      f.alimentacao = r2(f.alimentacao - v); resta = r2(resta - v);
    }
  }
  return fs;
}
/** Soma o líquido das antecipações a `e` (entra no total). */
const comAntec = (e: Entradas, l: Antecipacao[], dep: { valor: number }[] = []): Entradas => {
  const v = r2(l.reduce((s, a) => s + a.liquido, 0)), d = r2(dep.reduce((s, x) => s + x.valor, 0));
  return { ...e, antecipacao: v, deposito: d, total: r2(e.total + v + d) };
};

const pelaConta = (b: Boleto) => b.pago && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma);
const diaDe = (b: Boleto) => b.saiu?.data ?? b.pagarEm;
/** Nome usado no lançamento de retirada pessoal (Painel › Conta da empresa). */
export const RETIRADA = "RETIRADA PESSOAL";

// cache: o Painel e o checklist pedem a mesma conta na mesma abertura de página; faz uma vez só.
export const contaDaEmpresa = cache(async (lojaId: string, hoje: string): Promise<ContaEmpresa | null> => {
  const supabase = await supabaseServidor();
  const { data: sb } = await supabase.from("saldos_banco").select("data, saldo, atualizado_em").eq("loja_id", lojaId).lte("data", hoje).order("data", { ascending: false }).limit(2);
  const saldos = (sb ?? []).map((s) => ({ data: String(s.data), saldo: Number(s.saldo), em: Date.parse(String(s.atualizado_em)) }));
  const atual = saldos[0];
  if (!atual) return null;
  const ant = saldos[1] && saldos[1].data >= somarDias(atual.data, -10) ? saldos[1] : null;
  const inicio = ant?.data ?? atual.data;
  const [fechBruto, bols, antRes, depRes] = await Promise.all([
    fechamentosDaLoja(lojaId, somarDias(inicio, -40), hoje).catch(() => [] as Fechamento[]),
    boletosDaLoja(lojaId, somarDias(inicio, -5), somarDias(segundaDa(hoje), 9)).catch(() => [] as Boleto[]),
    supabase.from("antecipacoes").select("id, data, bruto, liquido, taxa_pct, criado_em").eq("loja_id", lojaId).gte("data", somarDias(inicio, -90)).lte("data", hoje),
    supabase.from("depositos").select("data, valor, criado_em").eq("loja_id", lojaId).gte("data", inicio).lte("data", hoje),
  ]);
  const deps = (depRes.error ? [] : depRes.data ?? []).map((d) => ({ data: String(d.data), valor: Number(d.valor), em: Date.parse(String(d.criado_em)) }));
  // Sem a etapa 21 do banco a consulta dá erro: segue sem antecipações.
  const antecs: Antecipacao[] = (antRes.error ? [] : antRes.data ?? []).map((a) => ({
    id: String(a.id), data: String(a.data), bruto: Number(a.bruto), liquido: Number(a.liquido), taxaPct: Number(a.taxa_pct ?? 0), em: Date.parse(String(a.criado_em)) }));
  const fech = tirarAntecipado(fechBruto, antecs);
  /** Antecipações que caíram entre o saldo `a` e o saldo `b` (ou até `ate`), com a mesma regra de horário dos pagamentos. */
  const antecEntre = <T extends { data: string; em: number }>(a: { data: string; em: number }, b: { data: string; em: number } | null, ate: string, lista: T[]) =>
    lista.filter((x) => x.data >= a.data && x.data <= ate && !(x.data === a.data && x.em <= a.em) && !(b && x.data === b.data && x.em > b.em));
  // Quando cada pagamento foi lançado como pago (só importa no dia de um saldo)
  const bordas = new Set([atual.data, ...(ant ? [ant.data] : [])]);
  const ids = bols.filter((b) => pelaConta(b) && bordas.has(diaDe(b))).map((b) => b.id);
  const em = new Map<string, number>();
  if (ids.length) {
    const { data: ts } = await supabase.from("boletos").select("id, atualizado_em").eq("loja_id", lojaId).in("id", ids);
    for (const t of ts ?? []) em.set(String(t.id), Date.parse(String(t.atualizado_em)));
  }
  /** Pago pela conta entre o saldo `a` e o saldo `b` (ou até hoje). */
  const pagosEntre = (a: { data: string; em: number }, b: { data: string; em: number } | null, ate: string) =>
    bols.filter((x) => {
      if (!pelaConta(x)) return false;
      const d = diaDe(x), t = em.get(x.id) ?? 0;
      if (d < a.data || d > ate) return false;
      if (d === a.data && (x.saiu?.extrato || t <= a.em)) return false; // já estava dentro do saldo `a`
      if (b && d === b.data && t > b.em) return false; // lançado depois do saldo `b`: fica para a próxima conta
      return true;
    });

  const entrou = comAntec(entradasDasVendas(fech, atual.data, hoje, hoje), antecEntre(atual, null, hoje, antecs), antecEntre(atual, null, hoje, deps));
  const pagos = pagosEntre(atual, null, hoje).map((b) => ({ dia: diaDe(b), nome: b.fornecedor, forma: b.forma, valor: b.saiu?.valor ?? b.valor })).sort((x, y) => (x.dia < y.dia ? -1 : 1));
  const pago = r2(pagos.reduce((s, x) => s + x.valor, 0));
  const semFech: string[] = [];
  const temFech = new Set(fech.map((f) => f.data));
  for (let d = atual.data; d <= hoje; d = somarDias(d, 1)) if (!temFech.has(d)) semFech.push(d);

  let conf: Conferencia | null = null;
  if (ant) {
    const e = comAntec(entradasDasVendas(fech, ant.data, atual.data, somarDias(atual.data, -1)), antecEntre(ant, atual, atual.data, antecs), antecEntre(ant, atual, atual.data, deps));
    const pagosC = pagosEntre(ant, atual, atual.data).map((b) => ({ dia: diaDe(b), nome: b.fornecedor, forma: b.forma, valor: b.saiu?.valor ?? b.valor })).sort((x, y) => (x.dia < y.dia ? -1 : 1));
    const p = r2(pagosC.reduce((s, x) => s + x.valor, 0));
    const previsto = r2(ant.saldo + e.total - p), diferenca = r2(atual.saldo - previsto);
    // Os cartões já entram sem a taxa da Cielo; a folga cobre a mistura de bandeiras e arredondamentos.
    const tolerancia = folgaCartoes(e.debito + e.creditoVale + e.taxa);
    const faltaFech: string[] = [];
    for (let d = ant.data; d < atual.data; d = somarDias(d, 1)) if (!temFech.has(d)) faltaFech.push(d);
    conf = { de: ant.data, saldoDe: ant.saldo, para: atual.data, entrou: e, pagos: pagosC, pago: p, previsto, informado: atual.saldo, diferenca, tolerancia, bateu: Math.abs(diferenca) <= tolerancia, faltaFech };
  }
  const domingo = somarDias(segundaDa(hoje), 6), dAm = proximoDiaUtil(somarDias(hoje, 1));
  const limite = dAm > domingo ? dAm : domingo;
  // Só o cartão: o Pix de hoje já entra no "agora" quando o fechamento de hoje é lançado.
  const amanha = { dia: dAm, entra: entradasDasVendas(fech, hoje, dAm, somarDias(hoje, -1)), hojeSemFech: !temFech.has(hoje) };
  const aPagar = bols.filter((b) => !b.pago && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma) && b.pagarEm <= limite && b.pagarEm >= somarDias(hoje, -30))
    .map((b) => ({ dia: b.pagarEm, nome: b.fornecedor, valor: b.valor })).sort((x, y) => (x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : y.valor - x.valor));
  return { data: atual.data, saldo: atual.saldo, entrou, pagos, pago, agora: r2(atual.saldo + entrou.total - pago), aPagar, semFech, naCielo: r2(diasNaCielo(fechBruto, antecs, hoje).reduce((t, d) => t + d.resta, 0)), retiradas: bols.filter((b) => b.fornecedor === RETIRADA).map((b) => ({ id: b.id, dia: diaDe(b), valor: b.valor })).sort((x, y) => (x.dia < y.dia ? 1 : -1)), antecipacoes: antecs.filter((a) => a.data >= somarDias(hoje, -30)).sort((x, y) => (x.data < y.data ? 1 : -1)), amanha, conf };
});

/** Um dia de vendas com crédito/vale ainda na Cielo (bruto, sem a taxa da maquininha). */
export type CreditoDia = { venda: string; vence: string; credito: number; vale: number; antecipado: number; resta: number };
export type CreditoAReceber = { dias: CreditoDia[]; resta: number; antecipacoes: Antecipacao[]; taxaPadrao: number };

/** Crédito e vale das vendas dos últimos 30 dias (D+30 ainda não passou), menos as antecipações (dos últimos 90 dias).
 *  A antecipação sai só do crédito, começando pelas vendas que vencem primeiro. O voucher não é antecipado. */
export function diasNaCielo(fech: Fechamento[], antecs: { data: string; bruto: number }[], hoje: string): CreditoDia[] {
  const dias: CreditoDia[] = fech
    .filter((f) => f.credito + f.alimentacao > 0 && proximoDiaUtil(somarDias(f.data, 30)) > hoje)
    .map((f) => ({ venda: f.data, vence: proximoDiaUtil(somarDias(f.data, 30)), credito: f.credito, vale: f.alimentacao, antecipado: 0, resta: r2(f.credito + f.alimentacao) }))
    .sort((x, y) => (x.venda < y.venda ? -1 : x.venda > y.venda ? 1 : 0));
  let falta = r2(antecs.filter((x) => x.data >= somarDias(hoje, -90)).reduce((t, x) => t + x.bruto, 0));
  for (const d of dias) {
    if (falta <= 0) break;
    const t = Math.min(d.credito, falta);
    d.antecipado = r2(t); d.resta = r2(d.resta - t); falta = r2(falta - t);
  }
  return dias;
}

/** Crédito e vale vendidos que ainda estão na Cielo (o que a loja pode antecipar), dia a dia, e as antecipações. */
export async function creditoAReceber(lojaId: string, hoje: string): Promise<CreditoAReceber> {
  const supabase = await supabaseServidor();
  const [fechBruto, antRes] = await Promise.all([
    fechamentosDaLoja(lojaId, somarDias(hoje, -45), hoje).catch(() => [] as Fechamento[]),
    supabase.from("antecipacoes").select("id, data, bruto, liquido, taxa_pct, criado_em").eq("loja_id", lojaId).gte("data", somarDias(hoje, -90)).lte("data", hoje),
  ]);
  const antecs: Antecipacao[] = (antRes.error ? [] : antRes.data ?? []).map((a) => ({
    id: String(a.id), data: String(a.data), bruto: Number(a.bruto), liquido: Number(a.liquido), taxaPct: Number(a.taxa_pct ?? 0), em: Date.parse(String(a.criado_em)) }));
  const dias = diasNaCielo(fechBruto, antecs, hoje);
  const lista = antecs.sort((x, y) => (x.data < y.data ? 1 : x.data > y.data ? -1 : y.em - x.em));
  return { dias, resta: r2(dias.reduce((t, d) => t + d.resta, 0)), antecipacoes: lista, taxaPadrao: lista[0]?.taxaPct || 2.67 };
}
