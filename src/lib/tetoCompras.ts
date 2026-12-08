// Teto de compras: a mesma regra da planilha Teto de Gasto, aba "Fluxo Semanal" (linha "PODE GASTAR EM VARIÁVEIS").
//
// Quem paga boleto de fornecedor é o débito + PIX. A semana é a do VENCIMENTO do boleto (segunda a domingo):
//   Débito + PIX que entram na semana  (dia a dia: o real, se o fechamento já foi lançado;
//                                      senão a média do mesmo dia da semana no mês anterior)
//   − contas fixas pagas pelo banco    (Pix inteiro; as outras, só o que o crédito/vale da semana não cobre)
//   − compras fixas do roteiro         (antes da semana começar vale o maior entre o planejado e a nota; depois, só a nota)
//   = limite de compras variáveis
//   × 80% (os outros 20% ficam de reserva no banco)
//   − variáveis já lançadas que vencem na semana
//   = ainda pode comprar.
// "Pedido de hoje": chega em ~2 dias úteis, o boleto vence 7 dias depois; cabe = (débito + PIX do dia − boletos do dia) × 80%,
// com o previsto do dia descontado pelo fator de segurança de cada dia da semana (o mesmo da planilha). Funções puras.
import type { Boleto } from "./dados";
import type { Fechamento } from "./fluxo";
import type { Roteiro } from "./planilhas/lerRoteiro";
import { diaUtil, diaUtilAnterior, proximoDiaUtil, somarDias } from "./datas";
import { creditoLiquido, debitoLiquido } from "./taxasCartao";
import { chaveFornecedor } from "./planilhas/lerCompras";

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
export type FixaSemana = { fornecedor: string; plano: number; nota: number; considerado: number };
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

/**
 * Fixas do roteiro com o dia em que o boleto vence (dia da compra + prazo, no próximo dia útil). Fixa paga em dinheiro fica de fora.
 * Os fornecedores de prazo longo ("14 dias", "28 dias": Atacadão, Souza, SDB, AAZ…) entram como na planilha: sem média, só a nota.
 */
function fixasComVencimento(roteiros: Roteiro[]) {
  const out: { fornecedor: string; valor: number; vence: string }[] = [];
  for (const r of roteiros) for (const s of r.semanas) {
    if (!s.inicio) continue;
    for (const i of s.itens) {
      const fixa = i.tipo.toLowerCase() === "fixa", longo = /\d+\s*dias/i.test(i.tipo);
      if ((!fixa && !longo) || /dinheiro|esp[eé]cie/i.test(i.comoPaga)) continue;
      const m = /(\d{1,2})\/(\d{1,2})/.exec(i.quando);
      let compra = somarDias(s.inicio, 2);
      if (m) {
        const mm = Number(m[2]);
        const ano = Number(s.inicio.slice(0, 4)) + (mm < Number(s.inicio.slice(5, 7)) ? 1 : 0);
        compra = `${ano}-${String(mm).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      }
      const prazo = /pix|vista/i.test(i.comoPaga) && !/boleto/i.test(i.comoPaga) ? 0 : Number(/(\d+)\s*dias?/i.exec(i.prazo)?.[1] ?? 7);
      out.push({ fornecedor: i.fornecedor, valor: fixa ? i.comprarAte : 0, vence: proximoDiaUtil(somarDias(compra, prazo)) });
    }
  }
  return out;
}

/** Teto da semana de vencimento que começa na segunda `ini`. */
export function tetoDaSemana(p: { ini: string; hoje: string; fechamentos: Fechamento[]; boletos: Boleto[]; roteiros: Roteiro[] }): TetoSemana {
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

  // Fixas: fornecedores marcados como fixa no roteiro.
  const plano = fixasComVencimento(p.roteiros);
  const nomes = new Map<string, string>();
  for (const f of plano) for (const k of f.fornecedor.split("/").map(chaveFornecedor).filter((k) => k.length >= 3)) if (!nomes.has(k)) nomes.set(k, f.fornecedor);
  const fixaDe = (forn: string) => {
    const k = chaveFornecedor(forn);
    for (const [c, nome] of nomes) if (k.includes(c) || c.includes(k)) return nome;
    return null;
  };
  const porFixa = new Map<string, { plano: number; nota: number }>();
  for (const f of plano.filter((x) => x.vence >= ini && x.vence <= fim)) {
    const v = porFixa.get(f.fornecedor) ?? { plano: 0, nota: 0 };
    v.plano += f.valor; porFixa.set(f.fornecedor, v);
  }
  const merc = daSemana.filter(mercadoria);
  const variaveis: TetoSemana["variaveis"] = [];
  for (const b of merc) {
    const nome = fixaDe(b.fornecedor);
    if (nome) { const v = porFixa.get(nome) ?? { plano: 0, nota: 0 }; v.nota += b.valor; porFixa.set(nome, v); }
    else variaveis.push({ fornecedor: b.fornecedor, valor: b.valor, data: b.pagarEm });
  }
  const comecou = hoje >= ini;
  const fixas = [...porFixa.entries()].map(([fornecedor, v]) => ({
    fornecedor, plano: r2(v.plano), nota: r2(v.nota), considerado: r2(comecou ? v.nota : Math.max(v.plano, v.nota)),
  })).sort((a, b) => b.considerado - a.considerado);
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
