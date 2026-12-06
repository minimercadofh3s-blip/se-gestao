// Cria Fluxo: contas da geração de caixa (funções puras, sem banco de dados).
// Meta semanal = recebimentos previstos − títulos − compras fixas − outras saídas (orçamento da semana).
// Meta mensal = % da venda prevista do mês (política da loja, padrão 5%).
import { ddmm, somarDias } from "./datas";
import { estimativaPorDiaDaSemana, type DiaPrevisao } from "./previsao";
import type { Fechamento } from "./fluxo";
import type { PrevistoGuardado } from "./capacidade";

export type ConfigFluxo = {
  abertura: string | null; saldoBanco: number | null; caixaFisico: number | null;
  pctMeta: number; prolaboreSemana: number; reservaMin: number; reservaSeg: number;
};
export const CONFIG_PADRAO: ConfigFluxo = { abertura: null, saldoBanco: null, caixaFisico: null, pctMeta: 0.05, prolaboreSemana: 0, reservaMin: 7000, reservaSeg: 20000 };

const r2 = (n: number) => Math.round(n * 100) / 100;
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);

export type DiaFluxo = { data: string; entradas: number; saidas: number; liquido: number; acumulado: number; saldo: number; estimado: boolean };
export type Orcamento = { recebimentos: number; titulos: number; fixas: number; outras: number; meta: number };

/** Dias da semana (segunda a domingo) a partir da previsão, com o acumulado de geração de caixa. */
export function diasDaSemana(dias: DiaPrevisao[], ini: string): DiaFluxo[] {
  const fim = somarDias(ini, 6);
  let ac = 0;
  return dias.filter((d) => d.data >= ini && d.data <= fim).map((d) => {
    const liquido = r2(d.entradas - d.saidas);
    ac = r2(ac + liquido);
    return { data: d.data, entradas: d.entradas, saidas: d.saidas, liquido, acumulado: ac, saldo: d.saldo, estimado: d.estimado };
  });
}

export function orcamentoDosDias(dias: DiaPrevisao[], ini: string): Orcamento {
  const fim = somarDias(ini, 6);
  const ds = dias.filter((d) => d.data >= ini && d.data <= fim);
  const recebimentos = soma(ds.map((d) => d.entradas)), titulos = soma(ds.map((d) => d.boletos)), fixas = soma(ds.map((d) => d.fixas)), outras = soma(ds.map((d) => d.outras));
  return { recebimentos: r2(recebimentos), titulos: r2(titulos), fixas: r2(fixas), outras: r2(outras), meta: r2(recebimentos - titulos - fixas - outras) };
}

export function orcamentoGuardado(g: PrevistoGuardado): Orcamento {
  return { recebimentos: g.entra, titulos: g.boletos, fixas: g.fixas, outras: g.outras, meta: g.entra - g.boletos - g.fixas - g.outras };
}

export type BoletoCritico = { fornecedor: string; valor: number; pagarEm: string };
export type PontoCritico = {
  data: string; saldo: number; abaixoDaReserva: boolean; negativo: boolean;
  sugestao: { fornecedor: string; valor: number; de: string; para: string; saldoDepois: number } | null;
};

/**
 * Dia de menor saldo da semana. Se ficar abaixo da reserva mínima, sugere adiar o maior título
 * que vence até esse dia para a segunda seguinte (o saldo daquele dia sobe no valor do título).
 */
export function pontoCritico(semana: DiaFluxo[], reservaMin: number, abertos: BoletoCritico[], ini: string): PontoCritico | null {
  if (!semana.length) return null;
  const menor = semana.reduce((a, b) => (b.saldo < a.saldo ? b : a));
  const abaixo = menor.saldo < reservaMin;
  let sugestao: PontoCritico["sugestao"] = null;
  if (abaixo) {
    const proximaSeg = somarDias(ini, 7);
    const candidatos = abertos.filter((b) => b.pagarEm >= semana[0].data && b.pagarEm <= menor.data).sort((a, b) => b.valor - a.valor);
    const c = candidatos[0];
    if (c) sugestao = { fornecedor: c.fornecedor, valor: c.valor, de: c.pagarEm, para: proximaSeg, saldoDepois: r2(menor.saldo + c.valor) };
  }
  return { data: menor.data, saldo: menor.saldo, abaixoDaReserva: abaixo, negativo: menor.saldo < 0, sugestao };
}

/** Venda prevista do mês: venda lançada + média do mesmo dia da semana (últimas 4 semanas) nos dias sem fechamento. */
export function vendaPrevistaDoMes(fechamentos: Fechamento[], mes: string, hoje: string): { total: number; lancada: number } {
  const { media } = estimativaPorDiaDaSemana(fechamentos, hoje);
  const real = new Map(fechamentos.filter((f) => f.data.startsWith(mes) && f.vendaSistema > 0).map((f) => [f.data, f.vendaSistema]));
  let total = 0, lancada = 0;
  for (let d = mes + "-01"; d.startsWith(mes); d = somarDias(d, 1)) {
    const v = real.get(d);
    if (v != null) { total += v; lancada += v; }
    else total += media[new Date(d + "T12:00:00Z").getUTCDay()];
  }
  return { total: r2(total), lancada: r2(lancada) };
}

/** Quantos dias o saldo paga as despesas fixas (despesa do mês ÷ 30). */
export function diasDeCobertura(saldo: number, despesaMes: number): number | null {
  if (!(despesaMes > 0)) return null;
  return Math.round((saldo / (despesaMes / 30)) * 10) / 10;
}

export type Veredito = { tipo: "sim" | "atencao" | "nao"; titulo: string; itens: string[] };

/** "Pode retirar?": simula uma retirada num dia e diz se cabe na semana. Usada também no navegador. */
export function simularRetirada(p: {
  valor: number; data: string; semana: DiaFluxo[]; meta: number; reservaMin: number; metaMes: number;
  proxima: { rotulo: string; meta: number } | null; brl: (v: number) => string;
}): Veredito {
  const { valor, data, semana, meta, reservaMin, brl } = p;
  const depois = semana.filter((d) => d.data >= data);
  if (!depois.length) return { tipo: "atencao", titulo: "Escolha um dia desta semana.", itens: [] };
  const menor = depois.reduce((a, b) => (b.saldo < a.saldo ? b : a));
  const novoMenor = r2(menor.saldo - valor);
  const itens = [
    `Meta da semana: de ${brl(meta)} para ${brl(r2(meta - valor))}.`,
    `Menor saldo da semana (${ddmm(menor.data)}): de ${brl(menor.saldo)} para ${brl(novoMenor)}. Reserva mínima: ${brl(reservaMin)}.`,
  ];
  if (p.metaMes > 0) itens.push(`Meta do mês: a retirada consome ${Math.round((valor / p.metaMes) * 100)}% da meta de ${brl(p.metaMes)}.`);
  if (p.proxima) itens.push(`Próxima janela: semana ${p.proxima.rotulo}, com geração prevista de ${brl(p.proxima.meta)}.`);
  if (novoMenor < 0) return { tipo: "nao", titulo: `Não. Falta dinheiro em ${ddmm(menor.data)}.`, itens };
  if (novoMenor < reservaMin) return { tipo: "nao", titulo: "Não recomendado nesta semana.", itens };
  if (valor > meta) return { tipo: "atencao", titulo: "Cabe no saldo, mas passa da meta da semana.", itens };
  return { tipo: "sim", titulo: "Pode retirar.", itens };
}
