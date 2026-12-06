// Cria Fluxo › Plano de ação da semana: transforma o fluxo previsto em instruções.
// Para cada semana: começa com quanto, entra quanto (débito, Pix, dinheiro), sai quanto (boletos marcados, compras do roteiro,
// folha), quanto sobra, quanto precisa sobrar (guardar + pró-labore) e, se faltar, o que fazer e em que ordem:
// 1) compras do roteiro que ainda não foram feitas (dá para adiar ou reduzir); 2) o gasto habitual no Pix e em dinheiro
// que não está na agenda; 3) a retirada; 4) boletos (só negociando a data) ou antecipar o crédito.
import type { DiaCaixa, Pagamento } from "./criaFluxoMotor";
import { somarDias } from "./datas";

export type Habitual = {
  /** Média semanal do que sai do banco fora dos boletos e da folha (últimas semanas do extrato). */
  compras: number; despesas: number; semId: number; pessoal: number; semanas: number;
  /** Média semanal paga em dinheiro da gaveta (compras em dinheiro + sangria). */
  dinheiro: number;
};
export type Passo = { tipo: "ok" | "atencao" | "ruim"; texto: string };
export type PlanoSemana = {
  ini: string; fim: string; completa: boolean;
  comeca: number | null; termina: number | null;
  entra: { debito: number; pix: number; dinheiro: number; total: number };
  sai: { boletos: number; roteiro: number; despesas: number; folha: number; avista: number; total: number };
  gera: number; precisa: number; guardar: number; retirada: number; habitual: number; folga: number;
  maiores: Pagamento[]; ajustaveis: Pagamento[];
  passos: Passo[]; resumo: Passo;
};

const r0 = (v: number) => Math.round(v);
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dia = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()] + " " + dm(iso);
const limpa = (s: string) => s.replace(/\s*\((roteiro|à vista|dinheiro)\)\s*$/i, "");

export function planoDaSemana(p: {
  dias: DiaCaixa[]; ini: string; hoje: string; guardar: number; retirada: number; habitual: Habitual | null;
  /** Folga das semanas seguintes (para dizer quanto dá para comprar a prazo hoje). */
  folgaDe?: (ini: string) => number | null;
}): PlanoSemana {
  const fim = somarDias(p.ini, 6);
  const ds = p.dias.filter((d) => d.data >= p.ini && d.data <= fim);
  const s = (k: keyof DiaCaixa) => ds.reduce((a, d) => a + (d[k] as number), 0);
  const entra = { debito: s("debito"), pix: s("pix"), dinheiro: s("dinheiro"), total: 0 };
  entra.total = entra.debito + entra.pix + entra.dinheiro;
  const sai = { boletos: s("titulos"), roteiro: s("roteiro"), despesas: s("despesas"), folha: s("folha"), avista: s("avista") + s("sangria"), total: 0 };
  sai.total = sai.boletos + sai.roteiro + sai.despesas + sai.folha + sai.avista;
  const gera = entra.total - sai.total;
  // Só os dias que ainda não passaram podem ser mudados.
  const pags = ds.flatMap((d) => d.pagamentos);
  const futuros = pags.filter((x) => x.data >= p.hoje);
  const ajustaveis = futuros.filter((x) => x.tipo === "roteiro" || x.tipo === "avista" && /\(à vista\)/.test(x.descricao)).sort((a, b) => b.valor - a.valor);
  const maiores = futuros.filter((x) => x.tipo === "titulo").sort((a, b) => b.valor - a.valor).slice(0, 3);
  const h = p.habitual;
  const parteDaSemana = ds.filter((d) => d.data >= p.hoje).length / 7;
  // As despesas fixas já estão no fluxo; o habitual é o que sai no Pix fora da agenda (compras e gastos sem nome).
  const habitual = h ? r0((h.compras + h.semId) * parteDaSemana) : 0;
  const precisa = p.guardar + p.retirada;
  const folga = gera - habitual - precisa;

  const passos: Passo[] = [];
  const comeca = ds[0] ? ds[0].bancoIni + ds[0].especieIni : null, termina = ds.at(-1)?.resta ?? null;

  if (folga >= 0) {
    passos.push({ tipo: "ok", texto: `Pode seguir o roteiro de compras como está, guardar ${brl0(p.guardar)} e retirar ${brl0(p.retirada)}.` });
  } else {
    let falta = -folga;
    const acoes: string[] = [];
    // 1) Compras do roteiro ainda não feitas.
    for (const x of ajustaveis) {
      if (falta <= 0) break;
      const corte = Math.min(x.valor, falta);
      acoes.push(corte >= x.valor - 1 ? `adiar o pedido de ${limpa(x.descricao)} (${brl0(x.valor)}, cai na ${dia(x.data)}) para a semana seguinte` : `reduzir o pedido de ${limpa(x.descricao)} de ${brl0(x.valor)} para ${brl0(x.valor - corte)}`);
      falta -= corte;
    }
    // 2) Gasto habitual fora da agenda: segurar até metade.
    if (falta > 0 && habitual > 0) {
      const corte = Math.min(falta, habitual / 2);
      acoes.push(`segurar ${brl0(corte)} do gasto no Pix e em dinheiro fora dos boletos (compra pequena, despesa que pode esperar)`);
      falta -= corte;
    }
    // 3) Retirada.
    if (falta > 0 && p.retirada > 0) {
      const corte = Math.min(falta, p.retirada);
      acoes.push(corte >= p.retirada ? "não fazer retirada nesta semana" : `retirar no máximo ${brl0(p.retirada - corte)} (em vez de ${brl0(p.retirada)})`);
      falta -= corte;
    }
    // 4) Boletos: só negociando.
    if (falta > 0 && maiores[0]) {
      acoes.push(`negociar mais prazo para ${limpa(maiores[0].descricao)} (${brl0(maiores[0].valor)}, ${dia(maiores[0].data)}) ou antecipar ${brl0(falta)} do crédito`);
      falta = 0;
    }
    acoes.forEach((a, i) => passos.push({ tipo: "atencao", texto: `${i + 1}º: ${a[0].toUpperCase() + a.slice(1)}.` }));
  }
  // Compra a prazo feita nesta semana cai depois: diz quanto cabe.
  if (p.folgaDe) {
    const daqui2 = somarDias(p.ini, 14), f2 = p.folgaDe(daqui2);
    if (f2 != null) passos.push({ tipo: f2 < 0 ? "ruim" : "atencao", texto: f2 < 0
      ? `Cuidado com compra nova a prazo: o que você comprar agora com 14 dias vence na semana de ${dm(daqui2)}, que já está ${brl0(-f2)} abaixo da meta. Só compre o que já está no roteiro.`
      : `Compra nova a prazo feita agora (14 dias) vence na semana de ${dm(daqui2)}: pelo previsto hoje, cabem até ${brl0(f2)} além do roteiro sem estourar a meta daquela semana.` });
  }
  const resumo: Passo = folga >= 0
    ? { tipo: "ok", texto: `Semana no caminho: guarda ${brl0(p.guardar)} e ainda sobra ${brl0(folga)}.` }
    : { tipo: "ruim", texto: `Para guardar ${brl0(p.guardar)} faltam ${brl0(-folga)}. Faça nesta ordem:` };
  return { ini: p.ini, fim, completa: ds.length === 7, comeca, termina, entra, sai, gera, precisa, guardar: p.guardar, retirada: p.retirada, habitual, folga, maiores, ajustaveis, passos, resumo };
}

/** Média semanal do gasto fora da agenda, pelo extrato (últimas `semanas` semanas antes de `ate`). */
export function habitualDoExtrato(lanc: { data: string; valor: number; grupo: string }[], ate: string, semanas = 4, dinheiroSemana = 0): Habitual | null {
  const de = somarDias(ate, -7 * semanas);
  const l = lanc.filter((x) => x.valor < 0 && x.data >= de && x.data < ate);
  if (!l.length) return null;
  const tot = (gs: string[]) => -l.filter((x) => gs.includes(x.grupo)).reduce((a, x) => a + x.valor, 0) / semanas;
  return {
    compras: r0(tot(["Compra de mercadoria"])), despesas: r0(tot(["Despesa da loja", "Impostos", "Tarifas e juros"])),
    semId: r0(tot(["Não identificado"])), pessoal: r0(tot(["Pró-labore e gastos pessoais"])), semanas, dinheiro: r0(dinheiroSemana),
  };
}
