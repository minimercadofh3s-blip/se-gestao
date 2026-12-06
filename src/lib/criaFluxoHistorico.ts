// Cria Fluxo › Meses fechados: a história de cada mês já fechado.
// Junta a DRE (resultado), os fechamentos de caixa (como a loja recebeu) e a conciliação do Itaú (o que aconteceu no banco),
// e compara com o que o plano pedia: guardar % da venda e retirar no máximo o pró-labore semanal.
import type { ConfigFluxo } from "./criaFluxo";
import type { Fechamento } from "./fluxo";
import type { Conciliacao } from "./planilhas/lerConciliacao";
import type { Dre, LinhaDre } from "./planilhas/lerDre";
import { normal } from "./planilhas/lerCompras";

const ABREV: Record<string, string> = { JAN: "01", FEV: "02", MAR: "03", ABR: "04", MAI: "05", JUN: "06", JUL: "07", AGO: "08", SET: "09", OUT: "10", NOV: "11", DEZ: "12" };
/** "Nov/26" → "2026-11". */
export function mesDaDre(rotulo: string): string | null {
  const m = /^([A-Za-zç]{3})\/(\d{2})$/.exec(rotulo.trim());
  const mm = m ? ABREV[normal(m[1])] : undefined;
  return m && mm ? `20${m[2]}-${mm}` : null;
}

export type Recebimentos = { debito: number; pix: number; dinheiro: number; credito: number; vale: number; convenio: number; total: number };
export type BancoDoMes = {
  saldoInicial: number; saldoFinal: number; entradas: number; saidas: number;
  grupos: { grupo: string; total: number }[]; pendentes: number; valorPendente: number; obs: string[];
};
export type MesFechado = {
  mes: string;              // aaaa-mm
  dias: number;
  venda: number; compras: number; despesas: number; financeiro: number; retiradas: number; sobra: number; lucro: number;
  taxasCartao: number; investimentos: number;
  recebimentos: Recebimentos | null;
  banco: BancoDoMes | null;
  plano: { meta: number; retiradaMax: number; bancoAlvo: number | null };
  desvio: { banco: number; retiradaAcima: number; aExplicar: number } | null;
  licoes: { tipo: "ok" | "atencao" | "ruim"; texto: string }[];
};

const linhaQue = (linhas: LinhaDre[], comeco: string) => linhas.find((l) => normal(l.conta).startsWith(normal(comeco)));
const val = (l: LinhaDre | undefined, i: number) => l?.valores[i]?.n ?? 0;
const ultimoDia = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();

export function recebimentosDoMes(fech: Fechamento[], mes: string): Recebimentos | null {
  const f = fech.filter((x) => x.data.startsWith(mes));
  if (!f.length) return null;
  const s = (k: (x: Fechamento) => number) => f.reduce((a, x) => a + k(x), 0);
  const r = { debito: s((x) => x.debito), pix: s((x) => x.pix), dinheiro: s((x) => x.dinheiro), credito: s((x) => x.credito), vale: s((x) => x.alimentacao), convenio: s((x) => x.convenio) };
  return { ...r, total: r.debito + r.pix + r.dinheiro + r.credito + r.vale + r.convenio };
}

export function bancoDoMes(c: Conciliacao | undefined): BancoDoMes | null {
  if (!c) return null;
  const sem = c.semanas.filter((s) => s.saldoInicial != null && s.saldoFinal != null);
  if (!sem.length) return null;
  const obs = c.semanas.filter((s) => s.saldoInicial == null && s.bate).map((s) => `${s.semana}: ${s.bate.toLowerCase()}`);
  const pend = c.pendencias.filter((p) => !/resolvid/i.test(p.status));
  return {
    saldoInicial: sem[0].saldoInicial!, saldoFinal: sem.at(-1)!.saldoFinal!,
    entradas: sem.reduce((a, s) => a + (s.entradas ?? 0), 0), saidas: sem.reduce((a, s) => a + (s.saidas ?? 0), 0),
    grupos: c.grupos.filter((g) => g.total > 0).map((g) => ({ grupo: g.grupo, total: g.total })),
    pendentes: pend.length, valorPendente: pend.reduce((a, p) => a + (p.valor ?? 0), 0), obs,
  };
}

/** A história de cada mês fechado da DRE (mais recente primeiro). */
export function mesesFechados(p: { dre: Dre; fechamentos: Fechamento[]; conciliacoes: Conciliacao[]; cfg: ConfigFluxo }): MesFechado[] {
  const { dre, cfg } = p;
  const L = dre.linhas;
  const out: MesFechado[] = [];
  dre.meses.forEach((rotulo, i) => {
    const mes = mesDaDre(rotulo);
    if (!mes || !/fechado/i.test(dre.situacao[i] ?? "")) return;
    const venda = val(linhaQue(L, "1."), i);
    if (!venda) return;
    const compras = -val(linhaQue(L, "4."), i);
    const deducoes = -val(linhaQue(L, "2."), i);
    const despOper = -val(linhaQue(L, "6."), i);
    const retiradas = -val(linhaQue(L, "Pró-labore"), i);
    const financeiro = -val(linhaQue(L, "10."), i);
    const lucro = val(linhaQue(L, "13."), i);
    const taxasCartao = -val(linhaQue(L, "Taxas de cartão"), i) - val(linhaQue(L, "Aluguel das maquininhas"), i);
    const investimentos = val(p.dre.foraDaDre.find((l) => normal(l.conta).includes("INVESTIMENTOS")), i);
    const despesas = despOper - retiradas + deducoes;
    const dias = ultimoDia(mes);
    const banco = bancoDoMes(p.conciliacoes.find((c) => c.mes === mes));
    const meta = venda * cfg.pctMeta;
    const retiradaMax = cfg.prolaboreSemana * (dias / 7);
    const bancoAlvo = banco ? banco.saldoInicial + meta : null;
    const retiradaAcima = Math.max(0, retiradas - retiradaMax);
    const desvio = banco && bancoAlvo != null
      ? { banco: banco.saldoFinal - bancoAlvo, retiradaAcima, aExplicar: Math.min(0, banco.saldoFinal - bancoAlvo + retiradaAcima) }
      : null;
    const rec = recebimentosDoMes(p.fechamentos, mes);

    const licoes: MesFechado["licoes"] = [];
    const cmv = compras / venda;
    licoes.push(cmv <= 0.65
      ? { tipo: "ok", texto: `Compras em ${(cmv * 100).toFixed(1).replace(".", ",")}% da venda, dentro do teto de 65%.` }
      : { tipo: "ruim", texto: `Compras em ${(cmv * 100).toFixed(1).replace(".", ",")}% da venda, acima do teto de 65%.` });
    if (retiradas === 0) licoes.push({ tipo: "atencao", texto: "Nenhuma retirada registrada na DRE deste mês: confira se as retiradas pessoais foram lançadas." });
    else if (retiradaMax > 0 && retiradaAcima > 0) licoes.push({ tipo: "ruim", texto: `As retiradas passaram ${moeda(retiradaAcima)} do limite de ${moeda(retiradaMax)} (${moeda(cfg.prolaboreSemana)} por semana).` });
    else if (retiradaMax > 0) licoes.push({ tipo: "ok", texto: `Retiradas dentro do limite de ${moeda(retiradaMax)}.` });
    if (financeiro > 0) licoes.push({ tipo: financeiro / venda > 0.01 ? "atencao" : "ok", texto: `Juros, tarifas e antecipação custaram ${moeda(financeiro)} (${((financeiro / venda) * 100).toFixed(1).replace(".", ",")}% da venda).` });
    if (banco && bancoAlvo != null) {
      licoes.push(banco.saldoFinal >= bancoAlvo
        ? { tipo: "ok", texto: `O banco fechou com ${moeda(banco.saldoFinal)}, acima do alvo de ${moeda(bancoAlvo)}.` }
        : { tipo: "ruim", texto: `O lucro foi de ${moeda(lucro)}, mas o banco ganhou só ${moeda(banco.saldoFinal - banco.saldoInicial)}: o caixa ficou ${moeda(bancoAlvo - banco.saldoFinal)} abaixo do alvo.` });
      if (banco.pendentes) licoes.push({ tipo: "atencao", texto: `${banco.pendentes} ${banco.pendentes > 1 ? "itens" : "item"} da conciliação em aberto (${moeda(banco.valorPendente)}).` });
    } else licoes.push({ tipo: "atencao", texto: "Sem conciliação bancária deste mês: não dá para medir quanto do resultado virou caixa." });

    out.push({ mes, dias, venda, compras, despesas, financeiro, retiradas, sobra: lucro + retiradas, lucro, taxasCartao, investimentos, recebimentos: rec, banco, plano: { meta, retiradaMax, bancoAlvo }, desvio, licoes });
  });
  return out.sort((a, b) => (a.mes < b.mes ? 1 : -1));
}

const moeda = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
