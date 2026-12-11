// DRE automática: monta a DRE do mês com o que já está lançado no site, sem digitar nada de novo.
//   • venda = venda do sistema dos fechamentos do mês;
//   • compras de mercadoria = "compras realizadas" dos fechamentos (o CMV fica só com as compras enquanto não houver inventário);
//   • cada despesa de Boletos cai na linha da tabela aprovada (dreContas.ts), pelo mês de consumo (ou o do vencimento);
//   • sem a folha lançada em Boletos, salários e benefícios saem da equipe (estimado);
//   • 6.6 = sobra / falta de caixa dos fechamentos + despesas pagas no caixa sem boleto ("conta variável").
// Junto, o checklist do fechamento: o que falta lançar para a DRE do mês ficar completa. Função pura.
import { linhaDaDre } from "./dreContas";
import { diferenca, type Fechamento } from "./fluxo";
import { ehMercadoria } from "./categorias";

export type BoletoDre = { categoria: string; conta: string; competencia: string; vencimento: string; valor: number; fornecedor: string;
  /** Parte de juros da parcela de empréstimo (o resto é amortização, fora da DRE). */
  juros?: number };
export type LinhaAuto = { nome: string; valor: number; qtd: number; fonte: string; estimado?: boolean; planilha?: number | null };
export type GrupoAuto = { cod: string; nome: string; sinal: 1 | -1; linhas: LinhaAuto[]; total: number };
export type ItemCheck = { ok: boolean; texto: string; link?: { href: string; texto: string } };
export type DreAuto = {
  mes: string; grupos: GrupoAuto[];
  receitaBruta: number; receitaLiquida: number; cmv: number; lucroBruto: number; despesas: number; ebitda: number; financeiro: number; lucro: number;
  fora: LinhaAuto[]; checklist: ItemCheck[]; diasComFechamento: number; diasDoMes: number; emAndamento: boolean;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Linhas de cada grupo, na ordem da planilha DRE Santo André. */
const ESTRUTURA: [string, string, 1 | -1, string[]][] = [
  ["1", "Receita operacional bruta", 1, ["Venda de mercadorias (PDV)"]],
  ["2", "(−) Deduções da receita bruta", -1, ["Simples Nacional (DAS)"]],
  ["4", "(−) Custo das mercadorias vendidas (CMV)", -1, ["(+) Compras de mercadorias"]],
  ["6.1", "Despesas com vendas", -1, ["Taxas de cartão e PIX", "Aluguel das maquininhas", "Sacolas, embalagens e limpeza", "Marketing"]],
  ["6.2", "Despesas com pessoal", -1, ["Salários e horas extras", "Encargos sociais (FGTS e INSS)", "Provisões de 13º salário e férias", "Benefícios (cesta, VR, VT)"]],
  ["6.3", "Despesas de ocupação", -1, ["Aluguel", "IPTU", "Seguro do imóvel e estoque"]],
  ["6.4", "Utilidades", -1, ["Energia elétrica", "Água e esgoto", "Gás, internet e telefone"]],
  ["6.5", "Despesas administrativas", -1, ["Pró-labore dos sócios (com INSS)", "Contabilidade", "Sistemas, monitoramento e segurança", "Manutenção, dedetização, licenças e anuais", "Veículo (combustível e manutenção)", "Outras despesas"]],
  ["6.6", "Outras receitas e despesas operacionais", -1, ["Sobra / falta de caixa", "Despesas pagas no caixa sem boleto"]],
  ["10", "Resultado financeiro", -1, ["Despesas financeiras (juros e tarifas)"]],
];
/** Contas que todo mês costumam ter: se faltar, o checklist avisa. */
const TODO_MES = ["Simples Nacional (DAS)", "Aluguel", "Energia elétrica", "Água e esgoto", "Gás, internet e telefone", "Contabilidade", "Pró-labore dos sócios (com INSS)"];

export function montarDreAuto(p: {
  mes: string; hoje: string; fechamentos: Fechamento[]; boletos: BoletoDre[];
  equipe?: { salarios: number; beneficios: number } | null;
  /** Valores da planilha DRE no mesmo mês, pelo nome da linha (para comparar). */
  planilha?: Map<string, number | null>;
}): DreAuto {
  const { mes } = p;
  const ult = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
  const fim = `${mes}-${String(ult).padStart(2, "0")}`;
  const ateDia = p.hoje < fim ? p.hoje : fim;
  const fs = p.fechamentos.filter((f) => f.data.startsWith(mes));
  const linhas = new Map<string, LinhaAuto>();
  const soma = (nome: string, valor: number, fonte: string, qtd = 1, estimado = false) => {
    const l = linhas.get(nome) ?? { nome, valor: 0, qtd: 0, fonte, estimado };
    l.valor = r2(l.valor + valor); l.qtd += qtd; linhas.set(nome, l);
  };
  // Vendas e compras pelos fechamentos
  soma("Venda de mercadorias (PDV)", fs.reduce((s, f) => s + f.vendaSistema, 0), "fechamentos do dia", fs.filter((f) => f.vendaSistema > 0).length);
  soma("(+) Compras de mercadorias", fs.reduce((s, f) => s + f.compras, 0), "compras realizadas (fechamentos)", fs.filter((f) => f.compras > 0).length);
  // Caixa: sobra/falta (sobra diminui a despesa) e despesas pagas no caixa sem boleto
  soma("Sobra / falta de caixa", -fs.reduce((s, f) => s + diferenca(f), 0), "diferença de caixa dos fechamentos", fs.length);
  soma("Despesas pagas no caixa sem boleto", fs.reduce((s, f) => s + f.contaVariavel, 0), "conta variável dos fechamentos", fs.filter((f) => f.contaVariavel > 0).length);
  // Boletos: despesas pelo mês de consumo (ou do vencimento)
  const fora = new Map<string, LinhaAuto>();
  let outras = 0;
  for (const b of p.boletos) {
    if (ehMercadoria(b.categoria)) continue;
    const m = (b.competencia || b.vencimento).slice(0, 7);
    if (m !== mes) continue;
    const l = linhaDaDre(b.categoria, b.conta);
    // Parcela de empréstimo: os juros são despesa financeira; só a amortização fica fora da DRE.
    const juros = l.fora && b.juros && b.juros > 0 && b.juros < b.valor ? b.juros : 0;
    if (juros) soma("Despesas financeiras (juros e tarifas)", juros, "Boletos (juros de empréstimo)");
    if (l.fora) { const x = fora.get(l.linha) ?? { nome: l.linha, valor: 0, qtd: 0, fonte: "Boletos" }; x.valor = r2(x.valor + b.valor - juros); x.qtd++; fora.set(l.linha, x); continue; }
    if (l.linha === "Outras despesas") outras++;
    soma(l.linha, b.valor, "Boletos");
  }
  // Folha: sem lançamento em Boletos, estima pela equipe
  // Mês em andamento: a folha estimada entra proporcional aos dias já fechados (como a venda).
  const fator = fim < p.hoje ? 1 : Math.min(1, fs.length / ult);
  const fonteEq = fator < 1 ? `equipe (Funcionários) · ${fs.length} de ${ult} dias` : "equipe (Funcionários)";
  if (p.equipe && !linhas.get("Salários e horas extras")?.valor) soma("Salários e horas extras", r2(p.equipe.salarios * fator), fonteEq, 1, true);
  if (p.equipe && !linhas.get("Benefícios (cesta, VR, VT)")?.valor) soma("Benefícios (cesta, VR, VT)", r2(p.equipe.beneficios * fator), fonteEq, 1, true);

  const grupos: GrupoAuto[] = ESTRUTURA.map(([cod, nome, sinal, ls]) => {
    const itens = ls.map((n) => ({ ...(linhas.get(n) ?? { nome: n, valor: 0, qtd: 0, fonte: "" }), planilha: p.planilha?.get(n) ?? null }));
    return { cod, nome, sinal, linhas: itens, total: r2(itens.reduce((s, l) => s + l.valor, 0)) };
  });
  const tot = (c: string) => grupos.find((g) => g.cod === c)?.total ?? 0;
  const receitaBruta = tot("1"), receitaLiquida = r2(receitaBruta - tot("2")), cmv = tot("4"), lucroBruto = r2(receitaLiquida - cmv);
  const despesas = r2(["6.1", "6.2", "6.3", "6.4", "6.5", "6.6"].reduce((s, c) => s + tot(c), 0));
  const ebitda = r2(lucroBruto - despesas), financeiro = tot("10"), lucro = r2(ebitda - financeiro);

  // ── Checklist do fechamento ──
  const checklist: ItemCheck[] = [];
  const faltam: string[] = [];
  for (let d = 1; d <= Number(ateDia.slice(8, 10)); d++) { const dia = `${mes}-${String(d).padStart(2, "0")}`; if (dia < p.hoje && !fs.some((f) => f.data === dia)) faltam.push(dia.slice(8, 10) + "/" + mes.slice(5, 7)); }
  checklist.push(faltam.length
    ? { ok: false, texto: `Fechamento do dia faltando: ${faltam.length > 6 ? faltam.slice(0, 6).join(", ") + ` e mais ${faltam.length - 6}` : faltam.join(", ")}`, link: { href: "/vendas", texto: "Lançar" } }
    : { ok: true, texto: "Todos os fechamentos do mês lançados" });
  for (const n of TODO_MES) {
    const l = linhas.get(n);
    checklist.push(l?.valor ? { ok: true, texto: `${n}: lançado` } : { ok: false, texto: `${n}: não lançado neste mês`, link: { href: "/boletos", texto: "Lançar" } });
  }
  const sal = linhas.get("Salários e horas extras");
  checklist.push(sal?.estimado ? { ok: false, texto: "Salários pela equipe (estimado): lance a folha em Boletos para ficar exato", link: { href: "/boletos", texto: "Lançar" } } : sal?.valor ? { ok: true, texto: "Folha lançada" } : { ok: false, texto: "Folha do mês não lançada", link: { href: "/boletos", texto: "Lançar" } });
  if (outras) checklist.push({ ok: false, texto: `${outras} ${outras === 1 ? "lançamento" : "lançamentos"} em "Outras despesas": confira se tem categoria melhor`, link: { href: "/boletos", texto: "Ver" } });
  checklist.push({ ok: false, texto: "Inventário (estoque final) ainda não entra: o CMV considera só as compras" });
  return { mes, grupos, receitaBruta, receitaLiquida, cmv, lucroBruto, despesas, ebitda, financeiro, lucro, fora: [...fora.values()], checklist, diasComFechamento: fs.length, diasDoMes: ult, emAndamento: fim >= p.hoje };
}
