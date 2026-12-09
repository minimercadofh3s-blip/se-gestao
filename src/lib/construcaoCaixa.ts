// Painel › Construção do caixa: quanto caixa a loja construiu desde a abertura do Cria Fluxo, em números.
// Construído no dia = o que o saldo do Itaú mudou no dia (pelo extrato) + o que mudou no dinheiro da loja
// (dinheiro contado, que já é depois da sangria − compras pagas em dinheiro). Planejado no dia = venda prevista do dia × meta de geração (%).
// Função pura: recebe tudo pronto.
import { proximoDiaUtil, somarDias } from "./datas";
import { creditoLiquido, debitoLiquido } from "./taxasCartao";
import { previsaoDoDia, type Fechamento } from "./fluxo";
import type { SemanaPlano } from "./criaFluxo";

export type DiaConstrucao = {
  data: string;
  venda: number | null; vendaPlan: number;
  /** null = ainda sem extrato ou sem fechamento do dia. */
  caixa: number | null; caixaPlan: number;
  /** O que o saldo do Itaú mudou e o que ficou de dinheiro na loja (as duas partes do caixa). */
  banco: number | null; especie: number | null;
  parcial: boolean;
};
export type Construcao = {
  abertura: string; ini: string; fim: string;
  meta: number; vendaSemana: number; planejado: number; construido: number; diferenca: number; vaiFechar: number;
  dias: DiaConstrucao[]; faltam: number; diasQueFaltam: number;
  mes: { meta: number; construido: number; planejado: number };
  /** Boletos em aberto que ainda vencem nesta semana (preenchido pelo Painel). */
  aPagarSemana?: number;
  /** As partes do construído na semana e o último dia que entrou na conta. */
  doBanco: number; daLoja: number; ate: string | null;
  /** A semana contada como história (preenchida pelo Painel). */
  historia?: HistoriaSemana;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function construcaoDoCaixa(p: {
  hoje: string; abertura: string; pctMeta: number; semanas: SemanaPlano[];
  saldos: { data: string; saldo: number }[];
  fechamentos: Fechamento[];
  pagosEmDinheiro: { data: string; valor: number }[];
  /** Último dia que o extrato cobre por inteiro (o dia do último extrato pode ser parcial). */
  extratoParcialEm?: string;
}): Construcao | null {
  const sem = p.semanas.find((s) => s.ini <= p.hoje && p.hoje <= s.fim) ?? p.semanas.find((s) => s.ini > p.hoje);
  if (!sem) return null;
  const saldo = new Map(p.saldos.map((s) => [s.data, s.saldo]));
  const fech = new Map(p.fechamentos.map((f) => [f.data, f]));
  const dinheiroPago = (d: string) => p.pagosEmDinheiro.filter((x) => x.data === d).reduce((s, x) => s + x.valor, 0);

  const dia = (d: string): DiaConstrucao => {
    const f = fech.get(d);
    const vendaPlan = r2(previsaoDoDia(p.fechamentos, d));
    const antes = saldo.get(somarDias(d, -1)), agora = saldo.get(d);
    const banco = antes != null && agora != null ? agora - antes : null;
    const especie = f ? f.dinheiro - dinheiroPago(d) : null;
    return {
      data: d, venda: f?.vendaSistema ? f.vendaSistema : null, vendaPlan,
      caixa: banco == null ? null : r2(banco + (especie ?? 0)), caixaPlan: r2(vendaPlan * p.pctMeta),
      banco: banco == null ? null : r2(banco), especie: banco == null || especie == null ? null : r2(especie),
      parcial: d === p.hoje || d === p.extratoParcialEm || (banco != null && !f),
    };
  };

  const dias: DiaConstrucao[] = [];
  for (let d = sem.ini; d <= sem.fim && d <= p.hoje; d = somarDias(d, 1)) dias.push(dia(d));
  const feitos = dias.filter((d) => d.caixa != null);
  const construido = r2(feitos.reduce((s, d) => s + d.caixa!, 0));
  const planejado = r2(feitos.reduce((s, d) => s + d.caixaPlan, 0));
  const diferenca = r2(construido - planejado);
  const diasQueFaltam = Math.round((Date.parse(sem.fim) - Date.parse(feitos.at(-1)?.data ?? somarDias(sem.ini, -1))) / 864e5);

  // Mês: desde a abertura até o último dia com extrato.
  const mesDias: DiaConstrucao[] = [];
  for (let d = somarDias(p.abertura, 1); d <= p.hoje; d = somarDias(d, 1)) if (d.slice(0, 7) === p.hoje.slice(0, 7)) mesDias.push(dia(d));
  const mf = mesDias.filter((d) => d.caixa != null);
  return {
    abertura: p.abertura, ini: sem.ini, fim: sem.fim,
    meta: sem.meta, vendaSemana: r2(sem.venda), planejado, construido, diferenca, vaiFechar: r2(sem.meta + diferenca),
    doBanco: r2(feitos.reduce((s, d) => s + (d.banco ?? 0), 0)), daLoja: r2(feitos.reduce((s, d) => s + (d.especie ?? 0), 0)), ate: feitos.at(-1)?.data ?? null,
    dias, faltam: r2(Math.max(0, sem.meta - construido)), diasQueFaltam,
    mes: { meta: r2(p.semanas.reduce((s, w) => s + w.meta, 0)), construido: r2(mf.reduce((s, d) => s + d.caixa!, 0)), planejado: r2(mf.reduce((s, d) => s + d.caixaPlan, 0)) },
  };
}

// ───────────────────────── A semana contada como história ─────────────────────────
// 1) Entrou: o que caiu no Itaú pelas vendas (Pix na hora, débito D+1 útil, crédito e vale D+30 útil) + o dinheiro das vendas.
// 2) Pagou: boletos e Pix pela conta + o que foi pago em dinheiro (a sangria já está fora do dinheiro contado: não desconta de novo). Sobrou = entrou − pagou (o caixa gerado de fato).
// 3) Planejado × realizado: venda e construção de caixa, até o último fechamento lançado.
export type HistoriaSemana = {
  ini: string; fim: string; ate: string;
  pix: number; debito: number; creditoVale: number; itau: number; dinheiro: number; entrou: number;
  /** Crédito e vale vendidos na semana: ainda vão cair (D+30). */
  aReceber: number;
  pagoBanco: number; qtdBanco: number; pagoDinheiro: number; qtdDinheiro: number; sangria: number; pagou: number;
  sobrou: number;
  /** Último dia com fechamento lançado (null = nenhum na semana) e se hoje ainda está sem fechamento. */
  ultimoFech: string | null; semFechHoje: boolean; diasFech: number;
  vendaPlan: number; vendaReal: number; pctMeta: number; metaAte: number; metaSemana: number; falta: number;
  /** Boletos e Pix em aberto que ainda saem do banco até domingo (preenchido pelo Painel). */
  aPagar?: number;
};

export function historiaDaSemana(p: {
  ini: string; fim: string; hoje: string; pctMeta: number; metaSemana: number;
  fechamentos: Fechamento[];
  /** Pagamentos feitos: data em que saíram, valor e forma (Boleto, Pix, Dinheiro, Sangria). */
  pagos: { data: string; valor: number; forma: string }[];
}): HistoriaSemana {
  const ate = p.hoje < p.fim ? p.hoje : p.fim;
  const fech = new Map(p.fechamentos.map((f) => [f.data, f]));
  let pix = 0, debito = 0, creditoVale = 0, dinheiro = 0, sangria = 0, aReceber = 0, vendaPlan = 0, vendaReal = 0, diasFech = 0;
  let ultimoFech: string | null = null;
  for (let d = p.ini; d <= ate; d = somarDias(d, 1)) {
    const f = fech.get(d);
    if (f) {
      pix += f.pix; dinheiro += f.dinheiro; sangria += f.sangria; aReceber += f.credito + f.alimentacao;
      vendaReal += f.vendaSistema; vendaPlan += previsaoDoDia(p.fechamentos, d); diasFech++; ultimoFech = d;
    }
    // Débito: vendas cujo próximo dia útil é hoje (D+1 útil). Crédito e vale: vendas de 30 dias atrás (D+30, no dia útil).
    for (const g of p.fechamentos) {
      if (proximoDiaUtil(somarDias(g.data, 1)) === d) debito += debitoLiquido(g.debito);
      if (proximoDiaUtil(somarDias(g.data, 30)) === d) creditoVale += creditoLiquido(g.credito, g.alimentacao);
    }
  }
  const naSemana = p.pagos.filter((x) => x.data >= p.ini && x.data <= ate);
  const emDinheiro = naSemana.filter((x) => /^dinheiro/i.test(x.forma));
  const peloBanco = naSemana.filter((x) => !/^(dinheiro|sangria)/i.test(x.forma));
  const pagoBanco = r2(peloBanco.reduce((s, x) => s + x.valor, 0)), pagoDinheiro = r2(emDinheiro.reduce((s, x) => s + x.valor, 0));
  const itau = r2(pix + debito + creditoVale), entrou = r2(itau + dinheiro);
  const pagou = r2(pagoBanco + pagoDinheiro), sobrou = r2(entrou - pagou);
  const metaAte = r2(vendaPlan * p.pctMeta);
  return {
    ini: p.ini, fim: p.fim, ate,
    pix: r2(pix), debito: r2(debito), creditoVale: r2(creditoVale), itau, dinheiro: r2(dinheiro), entrou, aReceber: r2(aReceber),
    pagoBanco, qtdBanco: peloBanco.length, pagoDinheiro, qtdDinheiro: emDinheiro.length, sangria: r2(sangria), pagou, sobrou,
    ultimoFech, semFechHoje: p.hoje <= p.fim && !fech.has(p.hoje), diasFech,
    vendaPlan: r2(vendaPlan), vendaReal: r2(vendaReal), pctMeta: p.pctMeta, metaAte, metaSemana: r2(p.metaSemana), falta: r2(Math.max(0, p.metaSemana - sobrou)),
  };
}
