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
  /** A conta da semana, linha a linha (o porquê do resultado). */
  conta: { rot: string; obs: string; valor: number; sinal: "+" | "-" | "=" }[];
  /** Compras variáveis que precisam ser menores (fornecedor, dia da compra, valor do roteiro, máximo a comprar). */
  cortes: { fornecedor: string; compra: string | undefined; de: number; para: number }[];
  porque: string | null; acoes: string[]; aindaFalta: number; fecho: string | null; aviso: Passo | null;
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
  /** Para explicar de onde vem o "guardar": venda prevista da semana e % da meta. */
  vendaPrevista?: number; pctMeta?: number;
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
  // Só compras VARIÁVEIS do roteiro que ainda não foram feitas: as fixas (Ceasa, hortifrúti, pão…) seguram a venda e não se cortam.
  const doRoteiro = futuros.filter((x) => x.compra && x.compra >= p.hoje && (x.tipo === "roteiro" || x.tipo === "avista"));
  const ajustaveis = doRoteiro.filter((x) => !x.fixa).sort((a, b) => b.valor - a.valor);
  const fixas = doRoteiro.filter((x) => x.fixa).reduce((a, x) => a + x.valor, 0);
  const maiores = futuros.filter((x) => x.tipo === "titulo").sort((a, b) => b.valor - a.valor).slice(0, 3);
  const h = p.habitual;
  const parteDaSemana = ds.filter((d) => d.data >= p.hoje).length / 7;
  // As despesas fixas já estão no fluxo; o habitual é o que sai no Pix fora da agenda (compras e gastos sem nome).
  const habitual = h ? r0((h.compras + h.semId) * parteDaSemana) : 0;
  const precisa = p.guardar + p.retirada;
  const folga = gera - habitual - precisa;

  const comeca = ds[0] ? ds[0].bancoIni + ds[0].especieIni : null, termina = ds.at(-1)?.resta ?? null;
  const sobra = gera - habitual;
  const pct = (v: number) => (entra.total > 0 ? Math.round((v / entra.total) * 100) + "%" : "");

  // 1) A conta, linha a linha.
  const itensSai = ([["boletos", sai.boletos], ["roteiro de compras", sai.roteiro], ["compras à vista", sai.avista], ["despesas da loja", sai.despesas], ["folha", sai.folha]] as [string, number][])
    .filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]);
  const conta: PlanoSemana["conta"] = [
    { rot: "Entra das vendas", obs: `débito ${brl0(entra.debito)} · Pix ${brl0(entra.pix)} · dinheiro ${brl0(entra.dinheiro)}`, valor: entra.total, sinal: "+" },
    { rot: "Contas já marcadas", obs: itensSai.map((x) => `${x[0]} ${brl0(x[1])}`).join(" · ") || "nenhuma", valor: sai.total, sinal: "-" },
  ];
  if (habitual > 0) conta.push({ rot: "Pix de costume", obs: `média do extrato das últimas ${h!.semanas} semanas · não está na agenda`, valor: habitual, sinal: "-" });
  conta.push({ rot: sobra >= 0 ? "Sobra da semana" : "A semana fica negativa", obs: "o que entra menos o que sai", valor: sobra, sinal: "=" });
  conta.push({ rot: "Meta: guardar", obs: p.vendaPrevista && p.pctMeta ? `${Math.round(p.pctMeta * 100)}% da venda prevista da semana (${brl0(p.vendaPrevista)})` : "parte da venda prevista", valor: p.guardar, sinal: "-" });
  if (p.retirada > 0) conta.push({ rot: "Sua retirada", obs: "pró-labore da semana", valor: p.retirada, sinal: "-" });
  conta.push({ rot: folga >= 0 ? "Folga" : "Falta para a meta", obs: folga >= 0 ? "dá para cumprir tudo" : "é isso que precisa ser resolvido", valor: folga, sinal: "=" });

  // 2) Por que falta: o que mais pesa.
  let porque: string | null = null;
  if (folga < 0) {
    const [nome, v] = itensSai[0] ?? ["contas", 0];
    const maior = nome === "boletos" && maiores[0] ? ` O maior é ${limpa(maiores[0].descricao)}, ${brl0(maiores[0].valor)} na ${dia(maiores[0].data)}.` : nome === "roteiro de compras" && ajustaveis[0] ? ` O maior é ${limpa(ajustaveis[0].descricao)}, ${brl0(ajustaveis[0].valor)}.` : "";
    porque = sobra < 0
      ? `As contas desta semana passam do que as vendas trazem: só para pagá-las faltam ${brl0(-sobra)}. O que mais pesa: ${nome}, ${brl0(v)} (${pct(v)} de tudo que entra).${maior}` +
        (comeca != null && termina != null ? ` Essa diferença sai do dinheiro que você já tem: começa a semana com ${brl0(comeca)} e termina com ${brl0(termina)}.` : "")
      : `As vendas pagam as contas e sobram ${brl0(sobra)}, mas a meta mais a retirada pedem ${brl0(precisa)}. O que mais pesa: ${nome}, ${brl0(v)} (${pct(v)} de tudo que entra).${maior}`;
  }

  // 3) O que fazer, em ordem: cada passo diz quanto resolve.
  const acoes: string[] = [];
  const cortes: PlanoSemana["cortes"] = [];
  let falta = Math.max(0, -folga);
  for (const x of ajustaveis) {
    if (falta <= 0) break;
    // Corta no máximo metade de cada compra variável: zerar a compra também derruba a venda.
    const corte = r0(Math.min(x.valor / 2, falta)), quando = x.compra ? dia(x.compra) : dia(x.data);
    cortes.push({ fornecedor: limpa(x.descricao), compra: x.compra, de: x.valor, para: x.valor - corte });
    acoes.push(`${limpa(x.descricao)} (variável, compra na ${quando}): comprar no máximo ${brl0(x.valor - corte)} em vez de ${brl0(x.valor)} (o resto fica para a semana seguinte). Resolve ${brl0(corte)}.`);
    falta -= corte;
  }
  if (falta > 0 && habitual > 0) {
    const corte = Math.min(falta, Math.round(habitual / 2));
    acoes.push(`Gastar no Pix no máximo ${brl0(habitual - corte)} fora dos boletos (o costume é ${brl0(habitual)}): só o que não pode esperar. Resolve ${brl0(corte)}.`);
    falta -= corte;
  }
  if (falta > 0 && p.retirada > 0) {
    const corte = Math.min(falta, p.retirada);
    acoes.push(corte >= p.retirada ? `Não fazer a retirada de ${brl0(p.retirada)} nesta semana. Resolve ${brl0(corte)}.` : `Retirar no máximo ${brl0(p.retirada - corte)} em vez de ${brl0(p.retirada)}. Resolve ${brl0(corte)}.`);
    falta -= corte;
  }
  for (const x of maiores) {
    if (falta <= 0) break;
    const corte = Math.min(x.valor, falta);
    acoes.push(`Tentar prorrogar o boleto de ${limpa(x.descricao)} (${brl0(x.valor)}, ${dia(x.data)}) para a semana seguinte. Se o fornecedor não aceitar, paciência: paga. Resolve ${brl0(corte)}.`);
    falta -= corte;
  }
  falta = r0(falta);
  let fecho: string | null = null;
  if (folga < 0) {
    const prox = p.folgaDe?.(somarDias(p.ini, 7)) ?? null;
    const protegidas = fixas > 0 ? ` As compras fixas (${brl0(fixas)}: Ceasa, hortifrúti e o que gira todo dia) ficam como estão: cortar nelas derruba a venda.` : "";
    fecho = !ajustaveis.length && falta > 0
      ? `Esta semana já está comprometida: os boletos vêm de compras feitas antes e não há compra variável para mexer. Não tem o que forçar: pague as contas e siga.${protegidas} Guarde o que sobrar${prox != null && prox > 0 ? `; a semana de ${dm(somarDias(p.ini, 7))} tem ${brl0(prox)} de folga para compensar` : ""}.`
      : falta > 0
        ? `Mesmo assim faltam ${brl0(falta)}: esta semana não fecha a meta inteira, e tudo bem.${protegidas} Guarde o que sobrar${prox != null && prox > 0 ? ` e compense na semana de ${dm(somarDias(p.ini, 7))}, que tem ${brl0(prox)} de folga` : ""}. Não faça compra variável nova a prazo.`
        : `Fazendo isso, a meta da semana fica garantida.${protegidas}`;
  }
  // 4) Compra nova a prazo feita agora vence daqui a 14 dias.
  let aviso: Passo | null = null;
  if (p.folgaDe) {
    const daqui2 = somarDias(p.ini, 14), f2 = p.folgaDe(daqui2);
    if (f2 != null) aviso = f2 < 0
      ? { tipo: "ruim", texto: `Compra nova a prazo: o que você comprar agora com 14 dias vence na semana de ${dm(daqui2)}, que já está ${brl0(-f2)} abaixo da meta. Só compre o que já está no roteiro.` }
      : { tipo: "atencao", texto: `Compra nova a prazo: o que você comprar agora com 14 dias vence na semana de ${dm(daqui2)}. Pelo previsto hoje, cabem até ${brl0(f2)} além do roteiro.` };
  }
  const passos: Passo[] = [];
  const resumo: Passo = folga >= 0
    ? { tipo: "ok", texto: `Dá para guardar ${brl0(p.guardar)}${p.retirada ? ` e retirar ${brl0(p.retirada)}` : ""}. Sobram ainda ${brl0(folga)}.` }
    : { tipo: "ruim", texto: `Do jeito que está, faltam ${brl0(-folga)} para guardar ${brl0(p.guardar)}${p.retirada ? ` e retirar ${brl0(p.retirada)}` : ""}.` };
  return { ini: p.ini, fim, completa: ds.length === 7, comeca, termina, entra, sai, gera, precisa, guardar: p.guardar, retirada: p.retirada, habitual, folga, maiores, ajustaveis, conta, cortes, porque, acoes, aindaFalta: falta, fecho, aviso, passos, resumo };
}

/** Média semanal do gasto fora da agenda, pelo extrato (últimas `semanas` semanas antes de `ate`). */
export function habitualDoExtrato(lanc: { data: string; valor: number; grupo: string }[], ate: string, semanas = 4, dinheiroSemana = 0): Habitual | null {
  const de = somarDias(ate, -7 * semanas);
  const l = lanc.filter((x) => x.valor < 0 && x.data >= de && x.data < ate);
  if (!l.length) return null;
  const tot = (gs: string[]) => -l.filter((x) => gs.includes(x.grupo)).reduce((a, x) => a + x.valor, 0) / semanas;
  return {
    compras: r0(tot(["Compra de mercadoria", "Compra do Ceasa"])), despesas: r0(tot(["Despesa da loja", "Impostos", "Tarifas e juros"])),
    semId: r0(tot(["Não identificado"])), pessoal: r0(tot(["Pró-labore e gastos pessoais"])), semanas, dinheiro: r0(dinheiroSemana),
  };
}
