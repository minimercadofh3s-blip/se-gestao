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

export type DiaFluxo = { data: string; saldoIni: number; entradas: number; saidas: number; titulos: number; fixas: number; outras: number; liquido: number; acumulado: number; saldo: number; estimado: boolean };
export type Orcamento = { recebimentos: number; titulos: number; fixas: number; outras: number; meta: number };

/** Dias da semana (segunda a domingo) a partir da previsão, com o acumulado de geração de caixa. */
export function diasDaSemana(dias: DiaPrevisao[], ini: string): DiaFluxo[] {
  const fim = somarDias(ini, 6);
  let ac = 0;
  return dias.filter((d) => d.data >= ini && d.data <= fim).map((d) => {
    const liquido = r2(d.entradas - d.saidas);
    ac = r2(ac + liquido);
    return { data: d.data, saldoIni: r2(d.saldo - liquido), entradas: d.entradas, saidas: d.saidas, titulos: d.boletos, fixas: d.fixas, outras: d.outras, liquido, acumulado: ac, saldo: d.saldo, estimado: d.estimado };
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
  /** Títulos a renegociar (maiores primeiro) até o menor saldo da semana chegar ao alvo (zero se negativo, senão a reserva). */
  sugestao: { titulos: BoletoCritico[]; total: number; para: string; alvo: number; saldoDepois: number; basta: boolean } | null;
};

/**
 * Dia de menor saldo da semana. Se ficar abaixo da reserva mínima, sugere adiar para a segunda seguinte
 * os maiores títulos que vencem até esse dia, um a um, até o menor saldo da semana chegar ao alvo.
 */
export function pontoCritico(semana: DiaFluxo[], reservaMin: number, abertos: BoletoCritico[], ini: string): PontoCritico | null {
  if (!semana.length) return null;
  const menor = semana.reduce((a, b) => (b.saldo < a.saldo ? b : a));
  const abaixo = menor.saldo < reservaMin;
  let sugestao: PontoCritico["sugestao"] = null;
  if (abaixo) {
    const para = somarDias(ini, 7);
    const alvo = menor.saldo < 0 ? 0 : reservaMin;
    const candidatos = abertos.filter((b) => b.pagarEm >= semana[0].data && b.pagarEm <= menor.data).sort((a, b) => b.valor - a.valor);
    const titulos: BoletoCritico[] = [];
    const minimo = () => Math.min(...semana.map((d) => d.saldo + soma(titulos.filter((t) => t.pagarEm <= d.data).map((t) => t.valor))));
    for (const c of candidatos) {
      if (minimo() >= alvo || titulos.length >= 4) break;
      titulos.push(c);
    }
    if (titulos.length) {
      const depois = r2(minimo());
      sugestao = { titulos, total: r2(soma(titulos.map((t) => t.valor))), para, alvo, saldoDepois: depois, basta: depois >= alvo };
    }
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

/** Venda prevista num período: venda lançada nos dias com fechamento, média do mesmo dia da semana nos outros. */
export function vendaPrevistaPeriodo(fechamentos: Fechamento[], de: string, ate: string, hoje: string): { total: number; lancada: number } {
  const { media } = estimativaPorDiaDaSemana(fechamentos, hoje);
  const real = new Map(fechamentos.filter((f) => f.vendaSistema > 0).map((f) => [f.data, f.vendaSistema]));
  let total = 0, lancada = 0;
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const v = real.get(d);
    if (v != null) { total += v; lancada += v; } else if (d >= hoje || d >= somarDias(hoje, -1)) total += media[new Date(d + "T12:00:00Z").getUTCDay()];
  }
  return { total: r2(total), lancada: r2(lancada) };
}

export type SemanaPlano = {
  ini: string; fim: string; dias: number; venda: number; lancada: number;
  meta: number; prolabore: number; necessaria: number; teto: number;
  alvo: number; prevista: number | null; saldoPrevisto: number | null; diferenca: number | null;
};

/**
 * Plano do mês: divide a meta da política (pct × venda prevista) semana a semana, a partir da abertura.
 * Meta = geração de caixa líquida (depois do pró-labore). Necessária = meta + pró-labore orçado.
 * Saldo-alvo = saldo de abertura + metas acumuladas. Prevista = geração pela agenda (recebimentos − títulos − fixas − outras).
 * Teto de compras = venda da semana anterior × 65% (regra do roteiro).
 */
export function planoDoMes(p: {
  mes: string; inicio: string; saldoAbertura: number; pctMeta: number; prolaboreSemana: number;
  fechamentos: Fechamento[]; hoje: string; dias: DiaPrevisao[];
}): SemanaPlano[] {
  const ultimo = somarDias(somarDias(p.mes + "-28", 4).slice(0, 7) + "-01", -1);
  const fimPrev = p.dias.at(-1)?.data ?? "";
  const out: SemanaPlano[] = [];
  let alvo = p.saldoAbertura;
  for (let ini = p.inicio; ini <= ultimo; ) {
    const dow = (new Date(ini + "T12:00:00Z").getUTCDay() + 6) % 7;
    const fim = [somarDias(ini, 6 - dow), ultimo].sort()[0];
    const dias = Math.round((Date.parse(fim) - Date.parse(ini)) / 864e5) + 1;
    const v = vendaPrevistaPeriodo(p.fechamentos, ini, fim, p.hoje);
    const segIni = somarDias(ini, -dow);
    const ant = vendaPrevistaPeriodo(p.fechamentos, somarDias(segIni, -7), somarDias(segIni, -1), p.hoje).total;
    const meta = r2(v.total * p.pctMeta), prolabore = r2((p.prolaboreSemana * dias) / 7);
    alvo = r2(alvo + meta);
    const coberta = fimPrev >= fim && p.dias.some((d) => d.data <= ini);
    let prevista: number | null = null, saldoPrevisto: number | null = null;
    if (coberta) {
      const ds = p.dias.filter((d) => d.data >= ini && d.data <= fim);
      prevista = r2(soma(ds.map((d) => d.entradas - d.saidas)));
      saldoPrevisto = ds.at(-1)?.saldo ?? null;
    }
    out.push({ ini, fim, dias, venda: v.total, lancada: v.lancada, meta, prolabore, necessaria: r2(meta + prolabore), teto: r2(ant * 0.65), alvo, prevista, saldoPrevisto, diferenca: saldoPrevisto == null ? null : r2(saldoPrevisto - alvo) });
    ini = somarDias(fim, 1);
  }
  return out;
}

/** Semana (segunda a domingo) do fluxo de caixa diário, no formato usado pelo gráfico, ponto crítico e simulador. */
export function semanaDoCaixa(dias: { data: string; bancoIni: number; especieIni: number; entradas: number; aPagar: number; titulos: number; roteiro: number; despesas: number; folha: number; resta: number; restaSemAntecipar: number; estimado: boolean }[], ini: string): DiaFluxo[] {
  const fim = somarDias(ini, 6);
  let ac = 0;
  return dias.filter((d) => d.data >= ini && d.data <= fim).map((d) => {
    const liquido = r2(d.entradas - d.aPagar);
    ac = r2(ac + liquido);
    return { data: d.data, saldoIni: r2(d.bancoIni + d.especieIni), entradas: d.entradas, saidas: d.aPagar, titulos: d.titulos, fixas: d.roteiro, outras: r2(d.despesas + d.folha), liquido, acumulado: ac, saldo: d.restaSemAntecipar, estimado: d.estimado };
  });
}
