// Previsão de saldo do Itaú, dia a dia (regras do CLAUDE.md):
// parte do saldo informado; soma as entradas das vendas (débito D+1 útil, crédito e vale D+30 no dia útil,
// Pix na hora; dias sem venda lançada usam a média do mesmo dia da semana dividida pelas formas de pagamento);
// subtrai os boletos (boleto/Pix), as compras fixas a entrar e a média de outras saídas por dia útil.
import { diaUtil, proximoDiaUtil, somarDias } from "./datas";
import type { Fechamento } from "./fluxo";

export type DiaPrevisao = {
  data: string; debito: number; creditoVale: number; pix: number; entradas: number;
  boletos: number; fixas: number; outras: number; saidas: number; saldo: number; estimado: boolean;
};

type BoletoPrev = { pagarEm: string; valor: number; forma: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Venda estimada de um dia: média do mesmo dia da semana nas últimas 4 semanas com venda. */
export function estimativaPorDiaDaSemana(fechamentos: Fechamento[], ate: string) {
  const base = fechamentos.filter((f) => f.vendaSistema > 0 && f.data <= ate && f.data > somarDias(ate, -28));
  const media = Array.from({ length: 7 }, (_, d) => {
    const l = base.filter((f) => new Date(f.data + "T12:00:00Z").getUTCDay() === d);
    return l.length ? l.reduce((s, f) => s + f.vendaSistema, 0) / l.length : 0;
  });
  const venda = base.reduce((s, f) => s + f.vendaSistema, 0) || 1;
  const parte = {
    debito: base.reduce((s, f) => s + f.debito, 0) / venda,
    creditoVale: base.reduce((s, f) => s + f.credito + f.alimentacao, 0) / venda,
    pix: base.reduce((s, f) => s + f.pix, 0) / venda,
  };
  return { media, parte };
}

export function preverSaldo(p: {
  saldo: number; saldoEm: string; ate: string; hoje: string;
  fechamentos: Fechamento[]; boletos: BoletoPrev[]; outrasPorDiaUtil: number; fixasAEntrar: { data: string; valor: number }[];
}): DiaPrevisao[] {
  const { media, parte } = estimativaPorDiaDaSemana(p.fechamentos, p.hoje);
  const real = new Map(p.fechamentos.filter((f) => f.vendaSistema > 0 || f.debito + f.credito + f.pix > 0).map((f) => [f.data, f]));
  // Venda de cada dia (real ou estimada) dividida pelas formas que entram no banco.
  const vendaDo = (d: string) => {
    const f = real.get(d);
    if (f) return { debito: f.debito, creditoVale: f.credito + f.alimentacao, pix: f.pix, estimado: false };
    if (d < somarDias(p.hoje, -1)) return { debito: 0, creditoVale: 0, pix: 0, estimado: false }; // passado sem lançamento
    const v = media[new Date(d + "T12:00:00Z").getUTCDay()];
    return { debito: v * parte.debito, creditoVale: v * parte.creditoVale, pix: v * parte.pix, estimado: true };
  };
  // Para cada dia de venda, em que dia cada parte cai no banco.
  const entra = new Map<string, { debito: number; creditoVale: number; pix: number; estimado: boolean }>();
  const somar = (dia: string, k: "debito" | "creditoVale" | "pix", v: number, est: boolean) => {
    const e = entra.get(dia) ?? { debito: 0, creditoVale: 0, pix: 0, estimado: false };
    e[k] += v; e.estimado ||= est && v > 0;
    entra.set(dia, e);
  };
  for (let d = somarDias(p.saldoEm, -40); d <= p.ate; d = somarDias(d, 1)) {
    const v = vendaDo(d);
    somar(proximoDiaUtil(somarDias(d, 1)), "debito", v.debito, v.estimado);
    somar(proximoDiaUtil(somarDias(d, 30)), "creditoVale", v.creditoVale, v.estimado);
    if (d > p.saldoEm) somar(d, "pix", v.pix, v.estimado);
  }

  const dias: DiaPrevisao[] = [];
  let saldo = p.saldo;
  for (let d = somarDias(p.saldoEm, 1); d <= p.ate; d = somarDias(d, 1)) {
    const e = entra.get(d) ?? { debito: 0, creditoVale: 0, pix: 0, estimado: false };
    const util = diaUtil(d);
    const debito = util ? e.debito : 0, creditoVale = util ? e.creditoVale : 0;
    const boletos = p.boletos.filter((b) => b.pagarEm === d && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma)).reduce((s, b) => s + b.valor, 0);
    const fixas = p.fixasAEntrar.filter((f) => f.data === d).reduce((s, f) => s + f.valor, 0);
    const outras = util ? p.outrasPorDiaUtil : 0;
    const entradas = debito + creditoVale + e.pix;
    const saidas = boletos + fixas + outras;
    saldo += entradas - saidas;
    dias.push({ data: d, debito: r2(debito), creditoVale: r2(creditoVale), pix: r2(e.pix), entradas: r2(entradas), boletos: r2(boletos), fixas: r2(fixas), outras: r2(outras), saidas: r2(saidas), saldo: r2(saldo), estimado: e.estimado });
  }
  return dias;
}
