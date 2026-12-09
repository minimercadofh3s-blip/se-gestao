import "server-only";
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
import { creditoLiquido, debitoLiquido, folgaCartoes } from "@/lib/taxasCartao";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Débito e crédito/vale já sem a taxa da maquininha; `taxa` = quanto a maquininha ficou. */
export type Entradas = { pix: number; debito: number; creditoVale: number; taxa: number; total: number; diasPix: string[] };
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
  /** Próximo dia útil: o que já se sabe que cai do cartão (débito e crédito/vale de fechamentos já lançados). */
  amanha: { dia: string; entra: Entradas; hojeSemFech: boolean };
  conf: Conferencia | null;
};

/** Pix de [de, ate] (dias com fechamento) + débito e crédito/vale que caem em (de, ate]. */
export function entradasDasVendas(fech: Fechamento[], de: string, ate: string, pixAte: string): Entradas {
  let pix = 0, debito = 0, creditoVale = 0, bruto = 0;
  const diasPix: string[] = [];
  for (const f of fech) {
    if (f.data >= de && f.data <= pixAte && f.pix) { pix += f.pix; diasPix.push(f.data); }
    const deb = proximoDiaUtil(somarDias(f.data, 1)), cre = proximoDiaUtil(somarDias(f.data, 30));
    if (deb > de && deb <= ate) { debito += debitoLiquido(f.debito); bruto += f.debito; }
    if (cre > de && cre <= ate) { creditoVale += creditoLiquido(f.credito, f.alimentacao); bruto += f.credito + f.alimentacao; }
  }
  return { pix: r2(pix), debito: r2(debito), creditoVale: r2(creditoVale), taxa: r2(bruto - debito - creditoVale), total: r2(pix + debito + creditoVale), diasPix };
}

const pelaConta = (b: Boleto) => b.pago && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma);
const diaDe = (b: Boleto) => b.saiu?.data ?? b.pagarEm;

export async function contaDaEmpresa(lojaId: string, hoje: string): Promise<ContaEmpresa | null> {
  const supabase = await supabaseServidor();
  const { data: sb } = await supabase.from("saldos_banco").select("data, saldo, atualizado_em").eq("loja_id", lojaId).lte("data", hoje).order("data", { ascending: false }).limit(2);
  const saldos = (sb ?? []).map((s) => ({ data: String(s.data), saldo: Number(s.saldo), em: Date.parse(String(s.atualizado_em)) }));
  const atual = saldos[0];
  if (!atual) return null;
  const ant = saldos[1] && saldos[1].data >= somarDias(atual.data, -10) ? saldos[1] : null;
  const inicio = ant?.data ?? atual.data;
  const [fech, bols] = await Promise.all([
    fechamentosDaLoja(lojaId, somarDias(inicio, -40), hoje).catch(() => [] as Fechamento[]),
    boletosDaLoja(lojaId, somarDias(inicio, -5), somarDias(segundaDa(hoje), 9)).catch(() => [] as Boleto[]),
  ]);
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

  const entrou = entradasDasVendas(fech, atual.data, hoje, hoje);
  const pagos = pagosEntre(atual, null, hoje).map((b) => ({ dia: diaDe(b), nome: b.fornecedor, forma: b.forma, valor: b.saiu?.valor ?? b.valor })).sort((x, y) => (x.dia < y.dia ? -1 : 1));
  const pago = r2(pagos.reduce((s, x) => s + x.valor, 0));
  const semFech: string[] = [];
  const temFech = new Set(fech.map((f) => f.data));
  for (let d = atual.data; d <= hoje; d = somarDias(d, 1)) if (!temFech.has(d)) semFech.push(d);

  let conf: Conferencia | null = null;
  if (ant) {
    const e = entradasDasVendas(fech, ant.data, atual.data, somarDias(atual.data, -1));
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
  return { data: atual.data, saldo: atual.saldo, entrou, pagos, pago, agora: r2(atual.saldo + entrou.total - pago), aPagar, semFech, amanha, conf };
}
