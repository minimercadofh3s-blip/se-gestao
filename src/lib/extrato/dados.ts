import "server-only";
// Extrato anexado no site: lê os lançamentos e as respostas guardadas e classifica cada lançamento.
import { supabaseServidor } from "../supabase/servidor";
import type { Loja } from "../dados";
import { conciliacoesDaLoja } from "../planilhas/conciliacao";
import { aprenderDasPlanilhas, classificar, type Aprendido, type Grupo } from "./classificar";
import { conciliacaoDoExtrato, resumoDoMes, type LancClass, type ResumoExtrato } from "./resumo";
import type { Conciliacao } from "../planilhas/lerConciliacao";
import { somarDias } from "../datas";
import { dreDaLoja } from "../planilhas/dre";

export type ExtratoLoja = { lancamentos: LancClass[]; saldos: { data: string; saldo: number }[]; regras: Aprendido[]; falta: boolean; erro?: string };

/** Lê em páginas de 1.000 (o limite de cada consulta). */
async function todasAsLinhas<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function extratoDaLoja(loja: Loja, de: string, ate: string): Promise<ExtratoLoja> {
  const supabase = await supabaseServidor();
  type Linha = { chave: string; data: string; valor: number; descricao: string; grupo: string | null };
  let linhas: Linha[] = [], regras: Aprendido[] = [];
  try {
    linhas = await todasAsLinhas<Linha>((a, b) => supabase.from("extrato_lancamentos").select("chave, data, valor, descricao, grupo")
      .eq("loja_id", loja.id).gte("data", de).lte("data", ate).order("data").order("chave").range(a, b));
    const { data: rg } = await supabase.from("extrato_regras").select("nome, grupo").eq("loja_id", loja.id);
    regras = (rg ?? []).map((r) => ({ nome: r.nome, grupo: r.grupo as Grupo }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { lancamentos: [], saldos: [], regras: [], falta: /extrato_/.test(msg), erro: msg };
  }
  const { data: sb } = await supabase.from("saldos_banco").select("data, saldo").eq("loja_id", loja.id).gte("data", somarDias(de, -40)).lte("data", ate).order("data");
  const [conc, dre] = await Promise.all([conciliacoesDaLoja(loja.cnpj).catch(() => null), dreDaLoja(loja.cnpj).catch(() => null)]);
  // Quem está na equipe (planilha Custo por funcionário) é folha, antes do que dizem as planilhas antigas de conciliação.
  // As respostas dadas no site continuam valendo mais.
  const equipe: Aprendido[] = (dre?.dados?.equipe.pessoas ?? []).map((f) => ({ nome: f.nome, grupo: "Folha e encargos" }));
  const planilha = aprenderDasPlanilhas((conc?.lista ?? []).flatMap((c) => c.respondidas ?? []));
  const lancamentos = linhas.map((l) => {
    const valor = Number(l.valor);
    const c = classificar({ descricao: l.descricao, valor, grupo: l.grupo }, [...regras, ...equipe], planilha, loja.cnpj);
    return { chave: l.chave, data: l.data, valor, descricao: l.descricao, nome: c.nome, grupo: c.grupo, origem: c.origem };
  });
  // Pix, dinheiro e outros pagamentos já lançados em Boletos (ex.: "Pagamento não previsto"): a saída do extrato
  // com o mesmo valor, no dia do pagamento ou até 3 dias depois, já fica respondida com o nome e a categoria lançados.
  const perguntas = lancamentos.filter((l) => l.origem === "pergunta" && l.valor < 0);
  if (perguntas.length) {
    const { data: bol } = await supabase.from("boletos").select("id, fornecedor, valor, vencimento, pago_em, forma, categoria")
      .eq("loja_id", loja.id).eq("pago", true).neq("forma", "Boleto").gte("vencimento", somarDias(de, -5)).lte("vencimento", ate);
    const livres = (bol ?? []).map((b) => ({ ...b, dia: String(b.pago_em ?? b.vencimento), valor: Number(b.valor) }));
    for (const l of perguntas) {
      const k = livres.findIndex((b) => Math.abs(b.valor + l.valor) < 0.011 && l.data >= b.dia && l.data <= somarDias(b.dia, 3));
      if (k < 0) continue;
      const b = livres.splice(k, 1)[0];
      const grupo: Grupo = b.categoria === "Mercadoria" ? (/^CEASA\b/i.test(String(b.fornecedor)) ? "Compra do Ceasa" : "Compra de mercadoria") : /Pessoal|Encargos|Benefícios/.test(String(b.categoria)) ? "Folha e encargos" : b.categoria === "Impostos" ? "Impostos" : "Despesa da loja";
      Object.assign(l, { grupo, nome: String(b.fornecedor), origem: "auto" });
    }
  }
  return { lancamentos, saldos: (sb ?? []).map((s) => ({ data: s.data, saldo: Number(s.saldo) })), regras, falta: false };
}

/** Meses com extrato anexado (aaaa-mm), do mais antigo ao mais novo. */
export const mesesDoExtrato = (e: ExtratoLoja) => [...new Set(e.lancamentos.map((l) => l.data.slice(0, 7)))].sort();

export function resumosDoExtrato(e: ExtratoLoja): ResumoExtrato[] {
  return mesesDoExtrato(e).map((m) => resumoDoMes(e.lancamentos, e.saldos, m)).filter((r): r is ResumoExtrato => !!r);
}

/** Conciliações para a DCC: o extrato anexado vale mais que a planilha do mesmo mês. */
export function juntarConciliacoes(planilha: Conciliacao[], e: ExtratoLoja): Conciliacao[] {
  const doExtrato = resumosDoExtrato(e).map(conciliacaoDoExtrato);
  const meses = new Set(doExtrato.map((c) => c.mes));
  return [...planilha.filter((c) => !meses.has(c.mes)), ...doExtrato].sort((a, b) => (a.mes < b.mes ? -1 : 1));
}
