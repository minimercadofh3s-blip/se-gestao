// Teto de compras: a mesma regra da planilha Teto de Gasto, aba "Fluxo Semanal" (linha "PODE GASTAR EM VARIÁVEIS").
//
// Quem paga boleto de fornecedor é o débito + PIX. A semana é a do VENCIMENTO do boleto (segunda a domingo):
//   Débito + PIX que entram na semana  (dia a dia: o real, se o fechamento já foi lançado;
//                                      senão a média do mesmo dia da semana no mês anterior)
//   − contas fixas pagas pelo banco    (Pix inteiro; as outras, só o que o crédito/vale da semana não cobre)
//   − compras fixas da semana          (src/lib/fixasSemana.ts; planejado = média real por semana dos 2 meses anteriores;
//                                      antes da semana começar vale o maior entre o planejado e a nota; depois, só a nota)
//   = limite de compras variáveis
//   × 80% (os outros 20% ficam de reserva no banco)
//   − variáveis já lançadas que vencem na semana
//   = ainda pode comprar.
// "Pedido de hoje": chega em ~2 dias úteis, o boleto vence 7 dias depois; cabe = (débito + PIX do dia − boletos do dia) × 80%,
// com o previsto do dia descontado pelo fator de segurança de cada dia da semana (o mesmo da planilha). Funções puras.
import type { Boleto } from "./dados";
import type { Fechamento } from "./fluxo";
import { qualFixa, type FixaMedia } from "./fixasSemana";
import { diaUtil, diaUtilAnterior, proximoDiaUtil, somarDias } from "./datas";
import { creditoLiquido, debitoLiquido } from "./taxasCartao";

/** Parte do limite que pode virar compra (a planilha usa 80%: guarda 20% de cada limite). */
export const PARTE_DO_LIMITE = 0.8;
/** Fator de segurança do previsto no "pedido de hoje", de segunda a sexta (planilha Fluxo Semanal, coluna N). */
const FATOR_DIA = [0.86, 0.95, 0.96, 0.79, 0.87];

const r2 = (v: number) => Math.round(v * 100) / 100;
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const pelaConta = (b: Boleto) => !["Sangria", "Dinheiro", "Cartão"].includes(b.forma);
const mercadoria = (b: Boleto) => (b.categoria || "Mercadoria") === "Mercadoria";
const mesAnterior = (iso: string) => {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

export type DiaEntrada = { data: string; debito: number; pix: number; previsto: boolean };
export type FixaSemana = { fornecedor: string; dias: string; plano: number; nota: number; considerado: number };
export type TetoSemana = {
  ini: string; fim: string;
  dias: DiaEntrada[];
  debito: number; pix: number; entra: number; previsto: boolean;
  creditoVale: number; contasPix: number; contasOutras: number; contas: number;
  fixas: FixaSemana[]; totFixas: number;
  limite: number; podeUsar: number;
  variaveis: { fornecedor: string; valor: number; data: string }[]; totVariaveis: number;
  aindaPode: number;
};
export type PedidoHoje = { chega: string; vence: string; cabe: number; semana: string };

/** Vendas de cada dia: o fechamento, se lançado; senão a média do mesmo dia da semana no mês anterior. */
function vendasDoDia(fech: Fechamento[]) {
  const real = new Map(fech.filter((f) => f.vendaSistema > 0 || f.debito > 0 || f.pix > 0).map((f) => [f.data, f]));
  const medias = new Map<string, { debito: number; pix: number }>();
  const media = (mes: string, d: number) => {
    const k = mes + "|" + d;
    if (!medias.has(k)) {
      const l = fech.filter((f) => f.data.startsWith(mes) && dow(f.data) === d && (f.debito > 0 || f.pix > 0));
      const m = (c: (f: Fechamento) => number) => { const v = l.map(c).filter((x) => x > 0); return v.length ? soma(v) / v.length : 0; };
      medias.set(k, { debito: m((f) => f.debito), pix: m((f) => f.pix) });
    }
    return medias.get(k)!;
  };
  return (d: string) => {
    const f = real.get(d);
    if (f) return { debito: f.debito, pix: f.pix, previsto: false };
    return { ...media(mesAnterior(d), dow(d)), previsto: true };
  };
}

/** Débito (líquido) e PIX que entram no banco no dia `d`. Débito: vendas do dia útil anterior até a véspera (D+1 útil). */
function entradaDoDia(venda: ReturnType<typeof vendasDoDia>, d: string): DiaEntrada {
  const pix = venda(d);
  let debito = 0, previsto = pix.previsto;
  if (diaUtil(d)) {
    for (let s = diaUtilAnterior(d); s < d; s = somarDias(s, 1)) {
      const v = venda(s);
      debito += debitoLiquido(v.debito);
      previsto ||= v.previsto;
    }
  }
  return { data: d, debito: r2(debito), pix: r2(pix.pix), previsto };
}

/** Teto da semana de vencimento que começa na segunda `ini`. */
export function tetoDaSemana(p: { ini: string; hoje: string; fechamentos: Fechamento[]; boletos: Boleto[]; fixas: FixaMedia[] }): TetoSemana {
  const { ini, hoje } = p;
  const fim = somarDias(ini, 6);
  const venda = vendasDoDia(p.fechamentos);
  const dias = Array.from({ length: 7 }, (_, k) => entradaDoDia(venda, somarDias(ini, k)));
  const debito = r2(soma(dias.map((d) => d.debito))), pix = r2(soma(dias.map((d) => d.pix)));

  // Crédito e vale que caem na semana (D+30 útil): pagam as contas fixas.
  const creditoVale = r2(soma(p.fechamentos.map((f) => {
    const cai = proximoDiaUtil(somarDias(f.data, 30));
    return cai >= ini && cai <= fim ? creditoLiquido(f.credito, f.alimentacao) : 0;
  })));

  const daSemana = p.boletos.filter((b) => pelaConta(b) && b.pagarEm >= ini && b.pagarEm <= fim);
  const contasL = daSemana.filter((b) => !mercadoria(b));
  const contasPix = r2(soma(contasL.filter((b) => b.forma === "Pix").map((b) => b.valor)));
  const contasOutras = r2(soma(contasL.filter((b) => b.forma !== "Pix").map((b) => b.valor)));
  const contas = r2(contasPix + Math.max(0, contasOutras - creditoVale));

  // Fixas: os fornecedores que vêm toda semana; o planejado é a média real por semana dos 2 meses anteriores.
  const porFixa = new Map<string, { plano: number; nota: number; dias: string }>();
  for (const f of p.fixas) porFixa.set(f.nome, { plano: f.semanal, nota: 0, dias: f.dias });
  const merc = daSemana.filter(mercadoria);
  const variaveis: TetoSemana["variaveis"] = [];
  for (const b of merc) {
    const f = qualFixa(p.fixas, b.fornecedor);
    if (f) porFixa.get(f.nome)!.nota += b.valor;
    else variaveis.push({ fornecedor: b.fornecedor, valor: b.valor, data: b.pagarEm });
  }
  const comecou = hoje >= ini;
  const fixas = [...porFixa.entries()].map(([fornecedor, v]) => ({
    fornecedor, dias: v.dias, plano: r2(v.plano), nota: r2(v.nota), considerado: r2(comecou ? v.nota : Math.max(v.plano, v.nota)),
  })).filter((f) => f.plano > 0 || f.nota > 0).sort((a, b) => b.considerado - a.considerado);
  const totFixas = r2(soma(fixas.map((f) => f.considerado)));
  const totVariaveis = r2(soma(variaveis.map((v) => v.valor)));

  const entra = r2(debito + pix);
  const limite = r2(entra - contas - totFixas);
  const podeUsar = r2(limite > 0 ? limite * PARTE_DO_LIMITE : limite);
  return {
    ini, fim, dias, debito, pix, entra, previsto: dias.some((d) => d.previsto),
    creditoVale, contasPix, contasOutras, contas, fixas, totFixas, limite, podeUsar,
    variaveis: variaveis.sort((a, b) => b.valor - a.valor), totVariaveis, aindaPode: r2(podeUsar - totVariaveis),
  };
}

/** Se fizer o pedido hoje: chega em ~2 dias úteis, boleto de 7 dias. Quanto cabe no dia do vencimento. */
export function pedidoDeHoje(p: { hoje: string; fechamentos: Fechamento[]; boletos: Boleto[] }): PedidoHoje {
  const chega = proximoDiaUtil(somarDias(p.hoje, 2));
  const vence = proximoDiaUtil(somarDias(chega, 7));
  const venda = vendasDoDia(p.fechamentos);
  const fator = FATOR_DIA[(dow(vence) + 6) % 7] ?? 1;
  // Débito e PIX do dia, cada um com o fator quando ainda é previsto.
  const pixV = venda(vence);
  let debito = 0;
  for (let s = diaUtilAnterior(vence); s < vence; s = somarDias(s, 1)) {
    const v = venda(s);
    debito += debitoLiquido(v.debito) * (v.previsto ? fator : 1);
  }
  const pix = pixV.pix * (pixV.previsto ? fator : 1);
  const boletos = soma(p.boletos.filter((b) => pelaConta(b) && b.pagarEm === vence).map((b) => b.valor));
  const v = debito + pix - boletos;
  const seg = somarDias(vence, -((dow(vence) + 6) % 7));
  return { chega, vence, cabe: r2(v > 0 ? v * PARTE_DO_LIMITE : v), semana: seg };
}
