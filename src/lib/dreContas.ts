// Em qual linha da DRE cada lançamento de Boletos entra (tabela aprovada pelo dono em 08/12/2026).
// A conta (Energia elétrica, Combustível…) decide; sem conta conhecida, vale a categoria.
// Numeração igual à da planilha DRE Santo André. Função pura (serve no navegador e no servidor).
import { MERCADORIA } from "./categorias";

export type LinhaDreAuto = {
  /** "4", "6.1"… ou "fora" (saída de caixa que não é despesa). */
  grupo: string;
  grupoNome: string;
  linha: string;
  fora?: boolean;
};

const G: Record<string, string> = {
  "1": "Receita bruta", "2": "Deduções da receita", "4": "Custo das mercadorias (CMV)",
  "6.1": "Despesas com vendas", "6.2": "Despesas com pessoal", "6.3": "Despesas de ocupação", "6.4": "Utilidades",
  "6.5": "Despesas administrativas", "6.6": "Outras receitas e despesas operacionais", "10": "Resultado financeiro",
  fora: "Fora da DRE",
};
const L = (grupo: string, linha: string): LinhaDreAuto => ({ grupo, grupoNome: G[grupo], linha, ...(grupo === "fora" ? { fora: true } : {}) });

/** Pela conta (nome do item), em minúsculas e sem acento. */
const PorConta: [RegExp, LinhaDreAuto][] = [
  [/^das\b|simples nacional/, L("2", "Simples Nacional (DAS)")],
  [/retirada pessoal|uso pessoal/, L("fora", "Retiradas pessoais (não é despesa da loja)")],
  [/inss do pro-?labore|pro-?labore/, L("6.5", "Pró-labore dos sócios (com INSS)")],
  [/inss|fgts/, L("6.2", "Encargos sociais (FGTS e INSS)")],
  [/13|ferias|rescisao/, L("6.2", "Provisões de 13º salário e férias")],
  [/salario|horas extras/, L("6.2", "Salários e horas extras")],
  [/cesta|vr |vr$|vale-transporte|vale transporte/, L("6.2", "Benefícios (cesta, VR, VT)")],
  [/combustivel|gasolina|etanol|diesel|manutencao do carro|veiculo/, L("6.5", "Veículo (combustível e manutenção)")],
  [/aluguel das maquininhas|maquininha/, L("6.1", "Aluguel das maquininhas")],
  [/sacola|embalage|limpeza/, L("6.1", "Sacolas, embalagens e limpeza")],
  [/taxas? de cartao/, L("6.1", "Taxas de cartão e PIX")],
  [/marketing|propaganda/, L("6.1", "Marketing")],
  [/iptu/, L("6.3", "IPTU")],
  [/seguro/, L("6.3", "Seguro do imóvel e estoque")],
  [/aluguel/, L("6.3", "Aluguel")],
  [/energia|luz/, L("6.4", "Energia elétrica")],
  [/agua|esgoto/, L("6.4", "Água e esgoto")],
  [/gas|internet|telefone|celular/, L("6.4", "Gás, internet e telefone")],
  [/contador|contabil/, L("6.5", "Contabilidade")],
  [/sistema|ponto|monitoramento|alarme|camera/, L("6.5", "Sistemas, monitoramento e segurança")],
  [/reforma|obra/, L("fora", "Investimentos em imobilizado no mês")],
  [/manutencao|dedetiza|ecad|alvara|vigilancia|licenca/, L("6.5", "Manutenção, dedetização, licenças e anuais")],
  [/tarifa|iof/, L("10", "Despesas financeiras (juros e tarifas)")],
  [/parcela|emprestimo|financiamento/, L("fora", "Amortização do principal de empréstimos")],
];

/** Pela categoria, quando a conta não diz. */
const PorCategoria: Record<string, LinhaDreAuto> = {
  [MERCADORIA]: L("4", "(+) Compras de mercadorias"),
  "Contas de consumo": L("6.4", "Gás, internet e telefone"),
  "Imóvel": L("6.3", "Aluguel"),
  "Impostos": L("2", "Simples Nacional (DAS)"),
  "Pessoal": L("6.2", "Salários e horas extras"),
  "Encargos trabalhistas": L("6.2", "Encargos sociais (FGTS e INSS)"),
  "Benefícios": L("6.2", "Benefícios (cesta, VR, VT)"),
  "Serviços e sistemas": L("6.5", "Sistemas, monitoramento e segurança"),
  "Taxas e licenças": L("6.5", "Manutenção, dedetização, licenças e anuais"),
  "Manutenção": L("6.5", "Manutenção, dedetização, licenças e anuais"),
  "Financeiro": L("10", "Despesas financeiras (juros e tarifas)"),
  "Veículo": L("6.5", "Veículo (combustível e manutenção)"),
  "Outras despesas": L("6.5", "Outras despesas"),
};

const limpa = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export function linhaDaDre(categoria: string | null | undefined, conta?: string | null): LinhaDreAuto {
  const cat = categoria || MERCADORIA;
  if (cat === MERCADORIA) return PorCategoria[MERCADORIA];
  const c = limpa(conta ?? "");
  if (c) for (const [re, l] of PorConta) if (re.test(c)) return l;
  return PorCategoria[cat] ?? PorCategoria["Outras despesas"];
}

/** "6.5. Despesas administrativas › Veículo (combustível e manutenção)" ou "não entra · Investimentos…". */
export const textoDre = (l: LinhaDreAuto) => (l.fora ? `não entra · ${l.linha}` : `${l.grupo}. ${l.grupoNome} › ${l.linha}`);

/** Parcela de empréstimo ou financiamento: a parcela sai do banco inteira; os juros vão para a DRE
 *  (Resultado financeiro) e o resto é amortização da dívida (fora da DRE). */
export const ehEmprestimo = (conta: string | null | undefined) => /parcela|emprestimo|financiamento/.test(limpa(conta ?? ""));
/** Juros da parcela, guardados na observação do boleto como "Juros: R$ 123,45". */
export function jurosDaObs(obs: string | null | undefined): number {
  const m = (obs ?? "").match(/Juros: R\$ ?([\d.]+,\d{2})/);
  return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : 0;
}
export const comJuros = (obs: string, juros: number) =>
  [obs.replace(/\s*·?\s*Juros: R\$ ?[\d.]+,\d{2}/g, "").trim(), juros > 0 ? "Juros: R$ " + juros.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""].filter(Boolean).join(" · ");
