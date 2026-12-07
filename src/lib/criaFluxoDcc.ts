// Cria Fluxo › DCC (Demonstração de Construção do Caixa).
// Parte do que a venda GEROU (fechamento de caixa, por forma de pagamento), tira o que foi PAGO de fato
// (conciliação do Itaú + compras pagas com dinheiro da gaveta) e chega no caixa que DEVIA ter se formado.
// Compara com o que se formou no banco (a DFC) e rastreia a diferença forma por forma: o que devia chegar, o que chegou, o que faltou.
import type { ConfigFluxo } from "./criaFluxo";
import type { Boleto } from "./dados";
import type { Fechamento } from "./fluxo";
import type { Conciliacao } from "./planilhas/lerConciliacao";
import type { Dre, LinhaDre } from "./planilhas/lerDre";
import type { Atraso } from "./jurosAtraso";
import { normal } from "./planilhas/lerCompras";
import { proximoDiaUtil, somarDias } from "./datas";

const ABREV: Record<string, string> = { JAN: "01", FEV: "02", MAR: "03", ABR: "04", MAI: "05", JUN: "06", JUL: "07", AGO: "08", SET: "09", OUT: "10", NOV: "11", DEZ: "12" };
/** "Nov/26" → "2026-11". */
export function mesDaDre(rotulo: string): string | null {
  const m = /^([A-Za-zç]{3})\/(\d{2})$/.exec(rotulo.trim());
  const mm = m ? ABREV[normal(m[1])] : undefined;
  return m && mm ? `20${m[2]}-${mm}` : null;
}

export type Tipo = "ok" | "atencao" | "ruim";
export type LinhaRastreio = { nome: string; prazo: string; devia: number; chegou: number | null; faltou: number | null; tipo: Tipo; explica: string };
export type Dcc = {
  mes: string;
  /** Mês em andamento: só até o último dia conciliado (ate). */
  parcial: boolean;
  ate: string | null;
  dias: number;
  temBanco: boolean;
  /** 1. Quanto a venda gerou. */
  gerado: { debito: number; pix: number; dinheiro: number; sangria: number; credito: number; vale: number; convenio: number; bruto: number; taxas: number; liquido: number };
  /** Ajuste de prazo (regime de caixa): débito cai em D+1 útil, crédito e vale em D+30. Já sem as taxas. */
  prazo: { doAnterior: number; paraDepois: number; aReceber: number };
  /** 2. Quanto foi pago de fato (null = sem conciliação do banco). */
  pago: {
    boletos: number | null; comprasPix: number | null; comprasNaoLancadas: number | null; fornDinheiro: number; fornSangria: number;
    despesas: number | null; naoIdentificado: number | null; operacao: number | null; retiradas: number | null; total: number | null;
  };
  /** 3. Quanto devia ter sobrado. */
  devia: number | null;
  /** 4. Quanto sobrou (DFC do Itaú). */
  banco: { inicial: number; final: number; entradas: number; saidas: number; formou: number } | null;
  /** 5. A diferença e onde ela está. */
  escapou: number | null;
  /** Juros e multa de boletos pagos com atraso no período (regime de caixa: pela data do pagamento). Já estão dentro dos boletos pagos. */
  juros: { valor: number; qtd: number; atrasados: number; maiores: { fornecedor: string; juros: number; dias: number }[] };
  /** Crédito que ficou na Cielo (não veio para o Itaú): fora do "escapou". */
  naCielo: number;
  rastreio: LinhaRastreio[];
  dre: { venda: number; lucro: number; retiradas: number; taxas: number; financeiro: number };
  conversao: number | null;
  taxaEfetiva: number;
  retiradas: { banco: number | null; dre: number; limite: number };
  cartaoEmpresa: number;
  quebraCaixa: number;
  obs: string[];
  pendencias: { item: string; valor: number }[];
  veredito: { tipo: Tipo; texto: string }[];
};

const linhaQue = (linhas: LinhaDre[], comeco: string) => linhas.find((l) => normal(l.conta).startsWith(normal(comeco)));
const val = (l: LinhaDre | undefined, i: number) => l?.valores[i]?.n ?? 0;
const ultimoDia = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
const moeda = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
const pct = (v: number) => (v * 100).toFixed(1).replace(".", ",") + "%";
const NOME_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Saídas do banco por grupo da conciliação. */
function saidasDoBanco(c: Conciliacao) {
  const s = { boletos: 0, comprasPix: 0, comprasNaoLancadas: 0, despesas: 0, retiradas: 0, naoIdentificado: 0 };
  for (const g of c.grupos) {
    const n = normal(g.grupo);
    if (n.startsWith("BOLETOS")) s.boletos += g.total;
    else if (n.includes("NAO LANCADA")) s.comprasNaoLancadas += g.total;
    else if (n.includes("LANCADA EM COMPRAS")) s.comprasPix += g.total;
    else if (n.includes("DESPESA")) s.despesas += g.total;
    else if (n.includes("PRO-LABORE") || n.includes("RETIRADA")) s.retiradas += g.total;
    else s.naoIdentificado += g.total;
  }
  return s;
}

/** A DCC de um mês. */
export function dccDoMes(p: {
  mes: string; dre: { venda: number; lucro: number; retiradas: number; taxas: number; financeiro: number };
  fechamentos: Fechamento[]; boletos: Boleto[]; conciliacao?: Conciliacao; cfg: ConfigFluxo; ate?: string; atrasos?: Atraso[];
}): Dcc {
  const { mes, dre, cfg } = p;
  const ate = p.ate ?? null;
  const dentro = (d: string) => d.startsWith(mes) && (!ate || d <= ate);
  const dias = ate ? Number(ate.slice(8, 10)) : ultimoDia(mes);
  const f = p.fechamentos.filter((x) => dentro(x.data));
  const s = (k: (x: Fechamento) => number) => f.reduce((a, x) => a + k(x), 0);
  const debito = s((x) => x.debito), pix = s((x) => x.pix), dinheiro = s((x) => x.dinheiro), sangria = s((x) => x.sangria);
  const credito = s((x) => x.credito), vale = s((x) => x.alimentacao), convenio = s((x) => x.convenio);
  const quebraCaixa = s((x) => x.dinheiro + x.debito + x.credito + x.alimentacao + x.convenio + x.pix - x.vendaSistema + x.sangria);
  const bruto = debito + pix + dinheiro + sangria + credito + vale;
  const taxas = dre.taxas;
  const liquido = bruto - taxas;
  // Taxa das maquininhas repartida entre débito, crédito e pix pelo volume (é o que a DRE junta em "Taxas de cartão e PIX").
  const baseTaxa = debito + credito + pix || 1;
  const liq = (v: number) => v - taxas * (v / baseTaxa);
  const fator = 1 - taxas / baseTaxa;

  // Ajuste de prazo: o banco do período recebe o débito, o crédito e o vale pela data em que CAEM, não pela data da venda.
  const ini = mes + "-01", fim = ate ?? `${mes}-${String(ultimoDia(mes)).padStart(2, "0")}`;
  const cai = (d: string, dias: number) => proximoDiaUtil(somarDias(d, dias));
  const ant = { deb: 0, cre: 0, vale: 0 }, dep = { deb: 0, cre: 0, vale: 0 };
  for (const x of p.fechamentos) {
    const prazos: [keyof typeof ant, number, number][] = [["deb", x.debito, 1], ["cre", x.credito, 30], ["vale", x.alimentacao, 30]];
    for (const [k, v, dias] of prazos) {
      if (!v) continue;
      const quando = cai(x.data, dias);
      if (x.data < ini && quando >= ini && quando <= fim) ant[k] += v;
      else if (x.data >= ini && x.data <= fim && quando > fim) dep[k] += v;
    }
  }
  const taxaDe = (k: keyof typeof ant, v: number) => (k === "vale" ? v : v * fator);
  const doAnterior = (Object.keys(ant) as (keyof typeof ant)[]).reduce((a, k) => a + taxaDe(k, ant[k]), 0);
  const paraDepois = (Object.keys(dep) as (keyof typeof dep)[]).reduce((a, k) => a + taxaDe(k, dep[k]), 0);
  const aReceber = liquido + doAnterior - paraDepois;

  // Compras pagas fora do banco (planilha de Compras): dinheiro da gaveta, sangria, cartão de crédito da empresa.
  let fornDinheiro = 0, fornSangria = 0, cartaoEmpresa = 0;
  for (const b of p.boletos) {
    if (!b.pago || !dentro(b.pagarEm)) continue;
    const forma = normal(b.forma);
    if (forma.includes("SANGRIA")) fornSangria += b.valor;
    else if (forma.includes("DINHEIRO") || forma.includes("A VISTA")) fornDinheiro += b.valor;
    else if (forma.includes("CARTAO")) cartaoEmpresa += b.valor;
  }

  const c = p.conciliacao;
  const sem = c?.semanas.filter((x) => x.saldoInicial != null && x.saldoFinal != null) ?? [];
  const temBanco = !!c && sem.length > 0;
  const sb = temBanco ? saidasDoBanco(c!) : null;
  const banco = temBanco
    ? (() => {
        const inicial = sem[0].saldoInicial!, final = sem.at(-1)!.saldoFinal!;
        return { inicial, final, entradas: sem.reduce((a, x) => a + (x.entradas ?? 0), 0), saidas: sem.reduce((a, x) => a + (x.saidas ?? 0), 0), formou: final - inicial };
      })()
    : null;
  const operacao = sb ? sb.boletos + sb.comprasPix + sb.comprasNaoLancadas + fornDinheiro + fornSangria + sb.despesas + sb.naoIdentificado : null;
  const total = sb && operacao != null ? operacao + sb.retiradas : null;
  const devia = total != null ? aReceber - total : null;
  let escapou = devia != null && banco ? devia - banco.formou : null;
  // Crédito que ficou na Cielo (não vem para o Itaú): não escapou, mas também não virou caixa no banco.
  let naCielo = 0;
  const e = c?.entradas;

  // Rastreio forma por forma.
  const rastreio: LinhaRastreio[] = [];
  const debLiq = liq(debito) + (ant.deb - dep.deb) * fator, creLiq = liq(credito) + (ant.cre - dep.cre) * fator, pixLiq = liq(pix);
  const valeCaixa = vale + ant.vale - dep.vale;
  const gaveta = dinheiro + sangria;
  if (temBanco && e) {
    // Com o extrato anexado, a Cielo vem separada (DB = débito, CD/VC = crédito). Na planilha antiga vinha junta.
    const separado = e.debito != null && e.credito != null;
    const chegouDeb = separado ? e.debito! : Math.min(e.cartoes, debLiq), chegouCre = separado ? e.credito! : e.cartoes - chegouDeb;
    // O crédito da loja fica na Cielo: o que não caiu no Itaú está lá (não é dinheiro que escapou).
    naCielo = Math.max(0, creLiq - chegouCre);
    if (escapou != null) escapou -= naCielo;
    rastreio.push({
      nome: "Crédito", prazo: "fica na Cielo", devia: creLiq, chegou: creLiq, faltou: 0, tipo: "atencao",
      explica: `O crédito fica na Cielo e não vem para o Itaú. Neste período, ${moeda(naCielo)} ficaram lá${chegouCre > 0 ? ` e ${moeda(chegouCre)} caíram no Itaú` : ""}. Não escapou, mas também não é caixa no banco: só vira dinheiro quando for antecipado ou transferido.`,
    });
    rastreio.push({
      nome: "Débito", prazo: "Cielo, D+1 útil · pela data em que cai", devia: debLiq, chegou: chegouDeb, faltou: debLiq - chegouDeb, tipo: "atencao",
      explica: "Já conta o débito pela data em que cai (o do fim do mês anterior entra, o dos últimos dias deste mês fica para o próximo). Se ainda falta, é repasse a menor da Cielo ou débito que caiu em outra conta.",
    });
    rastreio.push({
      nome: "Vale-alimentação", prazo: "Ticket, Pluxee, VR, ≈D+30", devia: valeCaixa, chegou: e.vale, faltou: valeCaixa - e.vale, tipo: "atencao",
      explica: "Cada operadora paga num prazo e cobra a sua taxa. Diferença grande indica vale retido ou pago em outra conta.",
    });
    rastreio.push({
      nome: "Pix", prazo: "na hora", devia: pixLiq, chegou: e.pix, faltou: pixLiq - e.pix, tipo: "atencao",
      explica: "Pix cai na hora. Se falta, houve pix das vendas recebido em outra chave ou conta.",
    });
    const destino = fornDinheiro + fornSangria + e.deposito;
    rastreio.push({
      nome: "Dinheiro da gaveta", prazo: "paga compras ou é depositado", devia: gaveta, chegou: destino, faltou: gaveta - destino, tipo: gaveta - destino > 0 ? "ruim" : "ok",
      explica: `Entraram ${moeda(gaveta)} na gaveta (${moeda(dinheiro)} conferidos + ${moeda(sangria)} de sangria). Saíram ${moeda(fornDinheiro)} em compras pagas em dinheiro, ${moeda(fornSangria)} em compras pagas na sangria e ${moeda(e.deposito)} depositados no Itaú.` +
        (gaveta - destino < 0 ? " Saiu mais do que entrou: usou sobra da gaveta do mês anterior." : gaveta - destino > 0 ? " O que sobra sem destino devia estar na gaveta. Se não está, saiu sem registro." : ""),
    });
    if (e.outros) rastreio.push({
      nome: "Entradas que não são venda", prazo: "empréstimo, devolução, rendimento", devia: 0, chegou: e.outros, faltou: -e.outros, tipo: "ok",
      explica: "Dinheiro que entrou no banco sem ser venda (empréstimo recebido, devolução de fornecedor, rendimento). Ele engorda o saldo, mas não é caixa que a loja formou: o empréstimo ainda vai ter que voltar.",
    });
    const soma = rastreio.reduce((a, r) => a + (r.faltou ?? 0), 0);
    if (escapou != null && Math.abs(escapou - soma) >= 1) rastreio.push({
      nome: "Ajuste de conferência", prazo: "", devia: 0, chegou: null, faltou: escapou - soma, tipo: "atencao",
      explica: "Diferença entre o resumo da conciliação e as abas das semanas.",
    });
    for (const r of rastreio) if (r.faltou != null && r.faltou <= 0 && r.tipo !== "ok") r.tipo = "ok";
    rastreio.sort((a, b) => (b.faltou ?? 0) - (a.faltou ?? 0));
  } else {
    rastreio.push({
      nome: "Dinheiro da gaveta", prazo: "paga compras ou é depositado", devia: gaveta, chegou: fornDinheiro + fornSangria, faltou: null, tipo: "atencao",
      explica: `Entraram ${moeda(gaveta)} na gaveta e ${moeda(fornDinheiro + fornSangria)} pagaram compras lançadas como dinheiro. O resto foi depositado, pagou outras coisas ou está na gaveta: só o extrato do Itaú do mês mostra qual. Anexe o extrato deste mês em Banco › Conciliação.`,
    });
  }

  // Veredito: os motivos do caixa não ter se formado, do maior para o menor.
  const veredito: Dcc["veredito"] = [];
  const nm = NOME_MES[Number(mes.slice(5, 7)) - 1];
  if (escapou != null && banco) {
    veredito.push(escapou > 0
      ? { tipo: "ruim", texto: `Em ${nm}, a venda gerou ${moeda(liquido)} já sem as taxas${Math.abs(doAnterior - paraDepois) >= 100 ? ` e, pelo prazo de cada cartão, ${moeda(aReceber)} caíam no período` : ""}, foram pagos ${moeda(total!)}, e devia ter sobrado ${moeda(devia!)}. O banco cresceu ${moeda(banco.formou)}${naCielo >= 1 ? ` e ${moeda(naCielo)} de crédito ficaram na Cielo` : ""}. Faltou formar ${moeda(escapou)} de caixa.` }
      : { tipo: "ok", texto: `Em ${nm}, o caixa formado (${moeda(banco.formou)} no banco${naCielo >= 1 ? ` + ${moeda(naCielo)} de crédito na Cielo` : ""}) cobriu o que devia ter sobrado (${moeda(devia!)}).` });
    const limiar = Math.max(200, liquido * 0.01);
    for (const r of rastreio) {
      if (r.faltou == null || r.faltou < limiar || r.nome === "Ajuste de conferência") continue;
      veredito.push({ tipo: r.tipo === "ok" ? "atencao" : r.tipo, texto: `${r.nome}: faltaram ${moeda(r.faltou)}${escapou! > 0 ? ` (${pct(r.faltou / escapou!)} do que escapou)` : ""}. Devia chegar ${moeda(r.devia)}, chegou ${moeda(r.chegou ?? 0)}.` });
    }
  } else {
    veredito.push({ tipo: "atencao", texto: `Sem a conciliação do Itaú de ${nm}: dá para saber o que a venda gerou, mas não quanto virou caixa.` });
  }
  if (naCielo >= 100) veredito.push({ tipo: "atencao", texto: `${moeda(naCielo)} de crédito ficaram na Cielo (não vieram para o Itaú). Não escaparam, mas não estão no banco: conte com eles só quando antecipar ou transferir.` });
  const limite = cfg.prolaboreSemana * (dias / 7);
  if (sb && sb.retiradas > limite) veredito.push({ tipo: "ruim", texto: `Retiradas pessoais pelo banco: ${moeda(sb.retiradas)}, ${moeda(sb.retiradas - limite)} acima do limite de ${moeda(limite)} (${moeda(cfg.prolaboreSemana)} por semana).` });
  if (sb && dre.retiradas - sb.retiradas >= 100) veredito.push({ tipo: "atencao", texto: `A DRE registra ${moeda(dre.retiradas)} de retiradas e o banco mostra ${moeda(sb.retiradas)}: ${moeda(dre.retiradas - sb.retiradas)} saíram por outro caminho (gaveta ou outra conta).` });
  if (sb?.comprasNaoLancadas) veredito.push({ tipo: "atencao", texto: `${moeda(sb.comprasNaoLancadas)} de compras pagas no Pix que não estão na planilha de Compras: entram como custo sem nota.` });
  if (sb?.naoIdentificado) veredito.push({ tipo: "atencao", texto: `${moeda(sb.naoIdentificado)} saíram do banco sem identificação.` });
  const obs = c ? c.semanas.filter((x) => x.saldoInicial == null && x.bate).map((x) => `${x.semana}: ${x.bate.toLowerCase()}`) : [];
  for (const o of obs) if (/folha/i.test(o)) veredito.push({ tipo: "atencao", texto: `A folha de fim de mês ainda não está no extrato (${o}). Quando entrar, o caixa formado diminui.` });
  if (cartaoEmpresa > 0) veredito.push({ tipo: "atencao", texto: `${moeda(cartaoEmpresa)} de compras pagas no cartão de crédito da empresa: não saíram do caixa neste mês, saem na fatura.` });
  if (Math.abs(quebraCaixa) >= 50) veredito.push({ tipo: quebraCaixa < 0 ? "ruim" : "atencao", texto: `Conferência dos caixas no mês: ${quebraCaixa < 0 ? "faltaram" : "sobraram"} ${moeda(Math.abs(quebraCaixa))} em relação à venda do sistema.` });
  // Juros e multa por atraso: já saíram dentro dos boletos, mas não compraram mercadoria
  const atr = (p.atrasos ?? []).filter((a) => dentro(a.pagoEm));
  const comJuros = atr.filter((a) => a.juros > 0);
  const juros = { valor: comJuros.reduce((a, x) => a + x.juros, 0), qtd: comJuros.length, atrasados: atr.length, maiores: [...comJuros].sort((a, b) => b.juros - a.juros).slice(0, 3).map((a) => ({ fornecedor: a.fornecedor, juros: a.juros, dias: a.dias })) };
  if (juros.valor >= 1) veredito.push({ tipo: juros.valor >= 100 ? "ruim" : "atencao", texto: `${moeda(juros.valor)} de juros e multa em ${juros.qtd} ${juros.qtd > 1 ? "boletos pagos" : "boleto pago"} com atraso${juros.maiores.length ? ` (maior: ${juros.maiores[0].fornecedor}, ${moeda(juros.maiores[0].juros)} por ${juros.maiores[0].dias} dias)` : ""}. É dinheiro que saiu sem virar mercadoria: na DRE entra como despesa financeira.` });
  const pendencias = (c?.pendencias ?? []).filter((x) => !/resolvid/i.test(x.status) && x.valor).map((x) => ({ item: x.item, valor: x.valor! }));
  if (pendencias.length) veredito.push({ tipo: "atencao", texto: `${pendencias.length} ${pendencias.length > 1 ? "pendências" : "pendência"} da conciliação em aberto (${moeda(pendencias.reduce((a, x) => a + x.valor, 0))}).` });

  return {
    mes, parcial: !!ate, ate, dias, temBanco,
    gerado: { debito, pix, dinheiro, sangria, credito, vale, convenio, bruto, taxas, liquido },
    prazo: { doAnterior, paraDepois, aReceber },
    pago: {
      boletos: sb?.boletos ?? null, comprasPix: sb?.comprasPix ?? null, comprasNaoLancadas: sb?.comprasNaoLancadas ?? null, fornDinheiro, fornSangria,
      despesas: sb?.despesas ?? null, naoIdentificado: sb?.naoIdentificado ?? null, operacao, retiradas: sb?.retiradas ?? null, total,
    },
    devia, banco, escapou, naCielo, juros, rastreio, dre,
    conversao: banco && dre.lucro > 0 && !ate ? banco.formou / dre.lucro : null,
    taxaEfetiva: taxas / baseTaxa,
    retiradas: { banco: sb?.retiradas ?? null, dre: dre.retiradas, limite },
    cartaoEmpresa, quebraCaixa, obs, pendencias, veredito,
  };
}

/** A DCC de cada mês fechado da DRE que tem fechamentos de caixa (mais recente primeiro). */
export function dccDosMeses(p: { dre: Dre; fechamentos: Fechamento[]; boletos: Boleto[]; conciliacoes: Conciliacao[]; cfg: ConfigFluxo; atrasos?: Atraso[] }): Dcc[] {
  const L = p.dre.linhas;
  const out: Dcc[] = [];
  p.dre.meses.forEach((rotulo, i) => {
    const mes = mesDaDre(rotulo);
    if (!mes || !p.fechamentos.some((f) => f.data.startsWith(mes))) return;
    const fechado = /fechado/i.test(p.dre.situacao[i] ?? "");
    const conc = p.conciliacoes.find((c) => c.mes === mes);
    // Mês em andamento: entra quando já há semana conciliada, e vai só até o fim dessa semana.
    const ate = fechado ? undefined : conc ? fimConciliado(conc, mes) : null;
    if (ate === null) return;
    const dre = {
      venda: val(linhaQue(L, "1."), i),
      lucro: val(linhaQue(L, "13."), i),
      retiradas: -val(linhaQue(L, "Pró-labore"), i),
      taxas: -val(linhaQue(L, "Taxas de cartão"), i),
      financeiro: -val(linhaQue(L, "10."), i),
    };
    out.push(dccDoMes({ mes, dre, fechamentos: p.fechamentos, boletos: p.boletos, conciliacao: conc, cfg: p.cfg, ate, atrasos: p.atrasos }));
  });
  return out.sort((a, b) => (a.mes < b.mes ? 1 : -1));
}

/** Último dia conciliado do mês: o fim da última semana com saldo final ("Semana 1 · 01 a 06/12"). */
function fimConciliado(c: Conciliacao, mes: string): string | null {
  const sem = c.semanas.filter((x) => x.saldoFinal != null);
  const m = /a (\d{2})\/(\d{2})/.exec(sem.at(-1)?.semana ?? "");
  return m ? `${mes.slice(0, 4)}-${m[2]}-${m[1]}` : null;
}
