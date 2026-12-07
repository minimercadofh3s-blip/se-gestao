// Resumo do mês a partir do extrato anexado: semanas (saldo bateu?), para onde foi o dinheiro, de onde veio,
// empresa × pró-labore e o que falta responder. Também monta a "conciliação" no formato que a DCC usa.
import { somarDias } from "../datas";
import type { Conciliacao } from "../planilhas/lerConciliacao";
import { ENTRADAS, SAIDAS, type Grupo, type Origem } from "./classificar";

export type LancClass = { chave: string; data: string; valor: number; descricao: string; nome: string; grupo: Grupo; origem: Origem };
export type SemanaExtrato = { rotulo: string; ini: string; fim: string; saldoInicial: number | null; entradas: number; saidas: number; saldoFinal: number | null; diferenca: number | null };
export type ResumoExtrato = {
  mes: string; de: string; ate: string;
  saldoInicial: number | null; saldoFinal: number | null;
  semanas: SemanaExtrato[];
  entradas: { grupo: Grupo; total: number; qtd: number }[];
  saidas: { grupo: Grupo; total: number; qtd: number }[];
  totalEntradas: number; totalSaidas: number;
  perguntas: { nome: string; total: number; qtd: number; lancamentos: LancClass[] }[];
  lancamentos: LancClass[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const segunda = (iso: string) => somarDias(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** Saldo no fim do dia `d`: o último saldo conhecido até esse dia. */
function saldoAte(saldos: { data: string; saldo: number }[], d: string): number | null {
  let v: number | null = null;
  for (const s of saldos) if (s.data <= d) v = s.saldo; else break;
  return v;
}

/** Resumo do mês (aaaa-mm) ou só de uma semana dele (`semana` = a segunda-feira, ou o dia 1º na semana que começa no mês anterior). */
/** As semanas (segunda a domingo) do mês até o último dia com extrato; a primeira começa no dia 1º. */
export function semanasDoMes(mes: string, ate: string): { ini: string; fim: string }[] {
  const out: { ini: string; fim: string }[] = [];
  for (let ini = mes + "-01"; ini <= ate && ini.startsWith(mes); ) {
    const fim = [somarDias(segunda(ini), 6), ate].sort()[0];
    out.push({ ini, fim });
    ini = somarDias(fim, 1);
  }
  return out;
}

export function resumoDoMes(todos: LancClass[], saldos: { data: string; saldo: number }[], mes: string, semana?: string): ResumoExtrato | null {
  const doMes = todos.filter((x) => x.data.startsWith(mes));
  if (!doMes.length) return null;
  const ultimo = doMes.reduce((m, x) => (x.data > m ? x.data : m), "");
  const de = semana ?? mes + "-01";
  const ate = semana ? [somarDias(segunda(semana), 6), ultimo].sort()[0] : ultimo;
  const l = doMes.filter((x) => x.data >= de && x.data <= ate).sort((a, b) => (a.data < b.data ? -1 : 1));
  const ss = [...saldos].sort((a, b) => (a.data < b.data ? -1 : 1));
  const n0 = semana ? semanasDoMes(mes, ultimo).findIndex((s) => s.ini === semana) + 1 : 1;
  const semanas: SemanaExtrato[] = [];
  for (let ini = de, n = n0; ini <= ate; n++) {
    const fim = [somarDias(segunda(ini), 6), ate].sort()[0];
    const doPeriodo = l.filter((x) => x.data >= ini && x.data <= fim);
    const entradas = r2(doPeriodo.filter((x) => x.valor > 0).reduce((s, x) => s + x.valor, 0));
    const saidas = r2(-doPeriodo.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0));
    const saldoInicial = saldoAte(ss, somarDias(ini, -1)), saldoFinal = saldoAte(ss, fim);
    const diferenca = saldoInicial != null && saldoFinal != null ? r2(saldoInicial + entradas - saidas - saldoFinal) : null;
    semanas.push({ rotulo: `Semana ${n} · ${dm(ini)} a ${dm(fim)}`, ini, fim, saldoInicial, entradas, saidas, saldoFinal, diferenca });
    ini = somarDias(fim, 1);
  }
  const porGrupo = (lista: readonly Grupo[], sinal: 1 | -1) =>
    lista.map((g) => {
      const x = l.filter((y) => y.grupo === g && Math.sign(y.valor) === sinal);
      return { grupo: g, total: r2(Math.abs(x.reduce((s, y) => s + y.valor, 0))), qtd: x.length };
    }).filter((x) => x.qtd > 0).sort((a, b) => b.total - a.total);
  const perg = new Map<string, LancClass[]>();
  for (const x of l.filter((y) => y.origem === "pergunta")) perg.set(x.nome || x.descricao, [...(perg.get(x.nome || x.descricao) ?? []), x]);
  return {
    mes, de, ate,
    saldoInicial: semanas[0]?.saldoInicial ?? null, saldoFinal: semanas.at(-1)?.saldoFinal ?? null,
    semanas,
    entradas: porGrupo(ENTRADAS as readonly Grupo[], 1), saidas: porGrupo(SAIDAS as readonly Grupo[], -1),
    totalEntradas: r2(l.filter((x) => x.valor > 0).reduce((s, x) => s + x.valor, 0)),
    totalSaidas: r2(-l.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0)),
    perguntas: [...perg.entries()].map(([nome, ls]) => ({ nome, total: r2(ls.reduce((s, x) => s + x.valor, 0)), qtd: ls.length, lancamentos: ls })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total)),
    lancamentos: l,
  };
}

/** A conciliação do mês no formato que a DCC usa (o repasse que entra e sai não conta: sai do depósito e das saídas). */
export function conciliacaoDoExtrato(r: ResumoExtrato): Conciliacao {
  const tot = (g: Grupo, lista: { grupo: Grupo; total: number }[]) => lista.find((x) => x.grupo === g)?.total ?? 0;
  const repasse = tot("Repasse (não é da loja)", r.saidas);
  const MAPA: Partial<Record<Grupo, string>> = {
    "Boleto de fornecedor": "Boletos de fornecedores", "Compra de mercadoria": "Compra lançada em Compras (PIX)", "Compra do Ceasa": "Ceasa · compra lançada em Compras (PIX)",
    "Despesa da loja": "Despesa da loja", "Folha e encargos": "Despesa da loja (folha)", "Impostos": "Despesa da loja (impostos)",
    "Tarifas e juros": "Despesa da loja (tarifas)", "Empréstimo": "Despesa da loja (empréstimo)",
    "Pró-labore e gastos pessoais": "Retirada pró-labore", "Não identificado": "Não identificado",
  };
  const grupos = r.saidas.filter((s) => MAPA[s.grupo]).map((s) => ({ grupo: MAPA[s.grupo]!, tipo: "", total: s.total }));
  const repSem = (s: SemanaExtrato) => r2(r.lancamentos.filter((x) => x.grupo === "Repasse (não é da loja)" && x.data >= s.ini && x.data <= s.fim).reduce((a, x) => a - x.valor, 0));
  const E = r.entradas;
  return {
    mes: r.mes,
    semanas: r.semanas.map((s) => ({
      semana: s.rotulo, saldoInicial: s.saldoInicial, entradas: r2(s.entradas - repSem(s)), saidas: r2(s.saidas - repSem(s)), saldoFinal: s.saldoFinal,
      bate: s.diferenca == null ? "" : Math.abs(s.diferenca) < 0.01 ? "Bateu" : "Não bateu", previstos: null, pagos: null, abertos: "",
    })),
    grupos, totalSaidas: r2(grupos.reduce((s, g) => s + g.total, 0)),
    pendencias: r.perguntas.map((p) => ({ semana: "", item: p.nome, valor: Math.abs(p.total), oQueFazer: "Responder em Banco › Conciliação", status: "Aberto" })),
    entradas: {
      cartoes: r2(tot("Cartão débito (Cielo)", E) + tot("Cartão crédito (Cielo)", E)), debito: tot("Cartão débito (Cielo)", E), credito: tot("Cartão crédito (Cielo)", E), vale: tot("Vale-alimentação", E), pix: tot("Pix das vendas", E),
      deposito: r2(tot("Depósito de dinheiro", E) - repasse),
      outros: r2(tot("Empréstimo recebido", E) + tot("Aporte ou transferência", E) + tot("Devolução", E) + tot("Rendimento", E) + tot("Outra entrada", E)),
      total: r2(r.totalEntradas - repasse), semanas: r.semanas.length,
    },
  };
}
