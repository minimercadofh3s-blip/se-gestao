// Cria Fluxo · motor do fluxo diário (funções puras, sem banco de dados).
// Regras combinadas com o dono (06/12/2026):
// - Entra no caixa só débito (D+1 dia útil), Pix (na hora) e dinheiro. O dinheiro do dia fica na operação da loja
//   e só conta no dia seguinte (aí pode ser depositado): o de sábado e domingo conta na segunda.
//   Crédito e vale NÃO entram: a loja antecipa. Viram "recebíveis livres para antecipar".
// - Em caixa = banco + espécie + o que entra no dia. A pagar = títulos + compras previstas do roteiro
//   + despesas (média conciliada sem a folha) + folha (dias 15 e 30) + 13º (dia 20) + compras à vista + sangria.
// - Loja fechada em 25/12 e 01/01 (venda zero).
// - Quando o que resta fica negativo, o dia mostra "Antecipar R$ X".
import { diaUtil, proximoDiaUtil, somarDias } from "./datas";
import { previsaoDoDia, type Fechamento } from "./fluxo";
import type { Roteiro } from "./planilhas/lerRoteiro";

const r2 = (n: number) => Math.round(n * 100) / 100;
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

/** Dias em que a loja fica fechada (venda zero). */
export const lojaFechada = (iso: string) => iso.endsWith("-12-25") || iso.endsWith("-01-01");

/** Dia útil anterior (ou o próprio dia, se for útil): salário que cai no fim de semana é pago antes. */
export function diaUtilAteh(iso: string): string {
  let d = iso;
  while (!diaUtil(d)) d = somarDias(d, -1);
  return d;
}

export type Pagamento = { data: string; valor: number; descricao: string; tipo: "titulo" | "roteiro" | "avista" | "folha" | "13";
  /** Compras do roteiro: dia da compra e se é fixa (Ceasa, hortifrúti… não se corta: mexe na venda). */
  compra?: string; fixa?: boolean };

/** Folha: adiantamento no dia 15 (40%) e saldo no dia 30; em dezembro, 2ª parcela do 13º no dia 20. Fim de semana: dia útil anterior. */
export function pagamentosDaFolha(p: { de: string; ate: string; folhaMes: number; decimo: number; pctAdiantamento?: number }): Pagamento[] {
  const out: Pagamento[] = [];
  const pct = p.pctAdiantamento ?? 0.4;
  if (!(p.folhaMes > 0)) return out;
  for (let m = p.de.slice(0, 7); m <= p.ate.slice(0, 7); m = somarDias(m + "-28", 5).slice(0, 7)) {
    const ult = somarDias(somarDias(m + "-28", 5).slice(0, 7) + "-01", -1);
    const trinta = ult < m + "-30" ? ult : m + "-30";
    out.push({ data: diaUtilAteh(m + "-15"), valor: r2(p.folhaMes * pct), descricao: "Folha · adiantamento (dia 15)", tipo: "folha" });
    out.push({ data: diaUtilAteh(trinta), valor: r2(p.folhaMes * (1 - pct)), descricao: "Folha · saldo (dia 30)", tipo: "folha" });
    if (m.endsWith("-12") && p.decimo > 0) out.push({ data: diaUtilAteh(m + "-20"), valor: r2(p.decimo), descricao: "13º salário · 2ª parcela (dia 20)", tipo: "13" });
  }
  return out.filter((x) => x.data >= p.de && x.data <= p.ate);
}

/** Compras do roteiro ainda não feitas: boleto (vence compra + prazo, no dia útil) e à vista (sai da espécie no dia da compra). */
export function comprasDoRoteiro(roteiros: Roteiro[], hoje: string): Pagamento[] {
  const out: Pagamento[] = [];
  for (const r of roteiros) for (const s of r.semanas) {
    if (!s.inicio) continue;
    for (const i of s.itens) {
      if (i.comprei != null || !(i.comprarAte > 0)) continue;
      const ano = (mm: number) => Number(s.inicio!.slice(0, 4)) + (mm < Number(s.inicio!.slice(5, 7)) ? 1 : 0);
      const datas = [...i.quando.matchAll(/(\d{1,2})\/(\d{1,2})/g)].map((m) => `${ano(Number(m[2]))}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
      const compras = datas.length ? datas : [somarDias(s.inicio, 2)]; // "Na semana": quarta-feira
      const avista = /dinheiro|sangria|vista/i.test(i.comoPaga) || /vista/i.test(i.prazo);
      const fixa = /^fix/i.test(i.tipo.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
      for (const c of compras) {
        if (c < hoje) continue;
        const valor = r2(i.comprarAte / compras.length);
        if (avista) out.push({ data: c, valor, descricao: `${i.fornecedor} (à vista)`, tipo: "avista", compra: c, fixa });
        else {
          const prazo = Number(/(\d+)\s*dias?/i.exec(i.prazo)?.[1] ?? 7);
          out.push({ data: proximoDiaUtil(somarDias(c, prazo)), valor, descricao: `${i.fornecedor} (roteiro)`, tipo: "roteiro", compra: c, fixa });
        }
      }
    }
  }
  return out;
}

export type DiaCaixa = {
  data: string; fechada: boolean; estimado: boolean;
  bancoIni: number; especieIni: number;
  debito: number; pix: number;
  dinheiro: number;             // dinheiro que fica disponível hoje (vendas de ontem)
  dinheiroVendido: number;      // dinheiro vendido hoje (fica na operação, conta amanhã)
  entradas: number; emCaixa: number;
  titulos: number; roteiro: number; despesas: number; folha: number; avista: number; sangria: number; aPagar: number;
  resta: number;                // saldo no fim do dia (já com a antecipação, se houve)
  restaSemAntecipar: number;
  banco: number; especie: number;
  credito: number;              // crédito + vale vendidos no dia (vira recebível)
  antecipar: number;            // quanto antecipar no dia para não ficar negativo
  recebiveis: number;           // recebíveis livres no fim do dia (depois da antecipação)
  pagamentos: Pagamento[];      // o que compõe o "a pagar" (títulos, roteiro, folha, à vista)
};

export type ParteVenda = { debito: number; pix: number; dinheiro: number; credito: number };

/** Média de venda por dia da semana (últimas 4 semanas) e a parte de cada forma de pagamento. */
export function baseDeVenda(fechamentos: Fechamento[], ate: string): { media: number[]; parte: ParteVenda; sangriaDia: number } {
  const base = fechamentos.filter((f) => f.vendaSistema > 0 && f.data <= ate && f.data > somarDias(ate, -28));
  const media = Array.from({ length: 7 }, (_, d) => {
    const l = base.filter((f) => dow(f.data) === d);
    return l.length ? soma(l.map((f) => f.vendaSistema)) / l.length : 0;
  });
  const venda = soma(base.map((f) => f.vendaSistema)) || 1;
  const parte = {
    debito: soma(base.map((f) => f.debito)) / venda, pix: soma(base.map((f) => f.pix)) / venda,
    dinheiro: soma(base.map((f) => f.dinheiro)) / venda, credito: soma(base.map((f) => f.credito + f.alimentacao)) / venda,
  };
  return { media, parte, sangriaDia: base.length ? soma(base.map((f) => f.sangria)) / base.length : 0 };
}

export function fluxoDeCaixa(p: {
  saldoBanco: number; saldoEm: string; especie: number; hoje: string; ate: string;
  fechamentos: Fechamento[];
  titulos: { pagarEm: string; valor: number; forma: string; fornecedor: string; pago: boolean }[];
  extras: Pagamento[];                 // roteiro, à vista, folha e 13º
  despesasPorDiaUtil: number;           // média conciliada sem a folha
  recebiveisIni?: number;               // crédito já disponível para antecipar (parcial da operadora)
  ajuste?: (iso: string) => number;     // fator de venda (Natal, Ano Novo); padrão 1
}): DiaCaixa[] {
  const { parte } = baseDeVenda(p.fechamentos, p.hoje);
  const real = new Map(p.fechamentos.filter((f) => f.vendaSistema > 0 || f.debito + f.pix + f.dinheiro > 0).map((f) => [f.data, f]));
  const vendaDo = (d: string) => {
    const f = real.get(d);
    if (f) return { debito: f.debito, pix: f.pix, dinheiro: f.dinheiro, credito: f.credito + f.alimentacao, sangria: f.sangria, estimado: false };
    if (d < somarDias(p.hoje, -1) || lojaFechada(d)) return { debito: 0, pix: 0, dinheiro: 0, credito: 0, sangria: 0, estimado: false };
    const v = previsaoDoDia(p.fechamentos, d) * (p.ajuste?.(d) ?? 1); // mesma previsão de Vendas › Fluxo do mês
    return { debito: v * parte.debito, pix: v * parte.pix, dinheiro: v * parte.dinheiro, credito: v * parte.credito, sangria: 0, estimado: true };
  };
  // Débito cai no próximo dia útil (inclui as vendas de antes do saldo que ainda não caíram).
  const debitoEm = new Map<string, { v: number; est: boolean }>();
  for (let d = somarDias(p.saldoEm, -6); d <= p.ate; d = somarDias(d, 1)) {
    const cai = proximoDiaUtil(somarDias(d, 1));
    if (cai <= p.saldoEm) continue;
    const v = vendaDo(d), e = debitoEm.get(cai) ?? { v: 0, est: false };
    debitoEm.set(cai, { v: e.v + v.debito, est: e.est || (v.estimado && v.debito > 0) });
  }
  const bancoSai = (f: string) => !/^(dinheiro|sangria|cart)/i.test(f);
  const dias: DiaCaixa[] = [];
  let banco = p.saldoBanco, especie = p.especie, recebiveis = p.recebiveisIni ?? 0;
  for (let d = somarDias(p.saldoEm, 1); d <= p.ate; d = somarDias(d, 1)) {
    const v = vendaDo(d), deb = debitoEm.get(d);
    const ontem = somarDias(d, -1);
    const debito = r2(deb?.v ?? 0), pix = r2(v.pix), dinheiro = ontem > p.saldoEm ? r2(vendaDo(ontem).dinheiro) : 0;
    const tits = p.titulos.filter((t) => t.pagarEm === d);
    const tBanco = soma(tits.filter((t) => bancoSai(t.forma)).map((t) => t.valor));
    const tEspecie = soma(tits.filter((t) => !bancoSai(t.forma) && !/^cart/i.test(t.forma)).map((t) => t.valor));
    const ex = p.extras.filter((x) => x.data === d);
    const roteiro = soma(ex.filter((x) => x.tipo === "roteiro").map((x) => x.valor));
    const folha = soma(ex.filter((x) => x.tipo === "folha" || x.tipo === "13").map((x) => x.valor));
    const avista = soma(ex.filter((x) => x.tipo === "avista").map((x) => x.valor)) + tEspecie;
    const despesas = diaUtil(d) ? p.despesasPorDiaUtil : 0;
    const sangria = r2(v.sangria);
    const bancoIni = banco, especieIni = especie;
    const entradas = r2(debito + pix + dinheiro);
    const aPagar = r2(tBanco + roteiro + despesas + folha + avista + sangria);
    banco = r2(banco + debito + pix - tBanco - roteiro - despesas - folha);
    especie = r2(especie + dinheiro - avista - sangria);
    // O dinheiro vendido hoje ainda não conta. Se faltar, antecipa o crédito: o valor entra no banco no mesmo dia.
    const restaSemAntecipar = r2(banco + especie);
    const credito = r2(v.credito);
    const falta = restaSemAntecipar < 0 ? r2(-restaSemAntecipar) : 0;
    banco = r2(banco + falta);
    const resta = r2(banco + especie);
    recebiveis = r2(recebiveis - falta + credito); // o crédito do dia só pode ser antecipado a partir de amanhã
    dias.push({
      data: d, fechada: lojaFechada(d), estimado: v.estimado || !!deb?.est,
      bancoIni, especieIni, debito, pix, dinheiro, dinheiroVendido: r2(v.dinheiro), entradas, emCaixa: r2(bancoIni + especieIni + entradas),
      titulos: r2(tBanco), roteiro: r2(roteiro), despesas: r2(despesas), folha: r2(folha), avista: r2(avista), sangria, aPagar,
      resta, restaSemAntecipar, banco, especie, credito, antecipar: falta, recebiveis,
      pagamentos: [
        ...tits.map((t) => ({ data: d, valor: t.valor, descricao: t.fornecedor + (bancoSai(t.forma) ? "" : " (dinheiro)"), tipo: "titulo" as const })),
        ...ex,
      ],
    });
  }
  return dias;
}
