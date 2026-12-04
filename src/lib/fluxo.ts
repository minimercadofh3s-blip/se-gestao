// Cálculos do Fluxo de Caixa (iguais aos da planilha). Funções puras, sem acesso ao banco.
import { proximoDiaUtil, somarDias } from "./datas";

export type Fechamento = {
  data: string;
  dinheiro: number; debito: number; credito: number; alimentacao: number; convenio: number; pix: number;
  vendaSistema: number; sangria: number; observacao: string;
  compras: number; custoFixo: number; contaVariavel: number;
};

/** CMV provisionado: 70% da venda prevista (regra da loja). */
export const CMV = 0.7;

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Total conferido = soma das formas de pagamento. */
export const conferido = (f: Fechamento) => r2(f.dinheiro + f.debito + f.credito + f.alimentacao + f.convenio + f.pix);
/** Diferença de caixa = total conferido − venda do sistema + sangria (+ sobra / − falta). */
export const diferenca = (f: Fechamento) => r2(conferido(f) - f.vendaSistema + f.sangria);

const diaSemana = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

/**
 * Previsão de venda de cada dia do mês (mesma regra da planilha):
 * dia com venda lançada → a própria venda; senão → média do mesmo dia da semana já lançado neste mês;
 * senão → média do mesmo dia da semana no mês anterior; senão → 0.
 */
export function previsaoDoMes(dias: string[], doMes: Fechamento[], mesAnterior: Fechamento[]): number[] {
  const media = (l: Fechamento[], dia: number) => {
    const v = l.filter((f) => f.vendaSistema > 0 && diaSemana(f.data) === dia).map((f) => f.vendaSistema);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  return dias.map((d) => {
    const f = doMes.find((x) => x.data === d);
    if (f && f.vendaSistema > 0) return f.vendaSistema;
    return r2(media(doMes, diaSemana(d)) ?? media(mesAnterior, diaSemana(d)) ?? 0);
  });
}

export type ResumoCmv = {
  vendaPrevista: number; provisao: number; compras: number; aindaPossoComprar: number; mediaPorDia: number | null; pctUsada: number;
  boletosDoMes: number; aindaPodeVencer: number; pctComprometido: number;
  vendaReal: number; cmvReal: number | null; margemReal: number | null; sobraProvisionado: number;
};

/** Venda prevista do mês = média da venda total dos meses anteriores informados (a planilha usa os 3 últimos). */
export function mediaMeses(totais: number[]): number {
  const v = totais.filter((t) => t > 0);
  return v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}

/** Quadros ①, ② e ③ da planilha. `diasRestantes` = de hoje até o fim do mês (null se o mês já passou). */
export function resumoCmv(vendaPrevista: number, fechamentos: Fechamento[], boletosDoMes: number, diasRestantes: number | null): ResumoCmv {
  const provisao = r2(vendaPrevista * CMV);
  const compras = r2(fechamentos.reduce((s, f) => s + f.compras, 0));
  const aindaPossoComprar = r2(provisao - compras);
  const vendaReal = r2(fechamentos.reduce((s, f) => s + f.vendaSistema, 0));
  const cmvReal = vendaReal ? compras / vendaReal : null;
  return {
    vendaPrevista, provisao, compras, aindaPossoComprar,
    mediaPorDia: diasRestantes === null ? null : r2(aindaPossoComprar / Math.max(1, diasRestantes)),
    pctUsada: provisao ? compras / provisao : 0,
    boletosDoMes: r2(boletosDoMes), aindaPodeVencer: r2(provisao - boletosDoMes), pctComprometido: provisao ? boletosDoMes / provisao : 0,
    vendaReal, cmvReal, margemReal: cmvReal === null ? null : 1 - cmvReal, sobraProvisionado: r2(vendaReal * CMV - compras),
  };
}

/** Dias do mês (aaaa-mm-dd) de um mês aaaa-mm. */
export function diasDoMes(mes: string): string[] {
  const dias: string[] = [];
  for (let d = mes + "-01"; d.startsWith(mes); d = somarDias(d, 1)) dias.push(d);
  return dias;
}

/** Débito que cai no banco em `dia`: débitos das vendas cujo próximo dia útil seguinte é `dia` (D+1 útil). */
export function debitoQueCai(fechamentos: Fechamento[], dia: string): number {
  return r2(fechamentos.filter((f) => proximoDiaUtil(somarDias(f.data, 1)) === dia).reduce((s, f) => s + f.debito, 0));
}
