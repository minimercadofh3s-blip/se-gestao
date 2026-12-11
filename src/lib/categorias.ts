// Categorias das contas a pagar (plano de contas), iguais às da planilha Custos Fixos.
// "Mercadoria" = compra para revender (fornecedor): só ela entra no teto de compras e no CMV.

/** Pagamento não previsto (pago na hora, sem estar programado): marcado no começo da observação. */
export const NAO_PREVISTO = "Não previsto";
export const ehNaoPrevisto = (obs: string | null | undefined) => /^n[ãa]o previsto\b/i.test((obs ?? "").trim());

export const MERCADORIA = "Mercadoria";

/** Nome usado no lançamento de retirada pessoal / pró-labore (Painel). */
export const RETIRADA = "RETIRADA PESSOAL";
/** Nome do lançamento da taxa da antecipação do crédito (só para a DRE; não aparece em Boletos). */
export const TAXA_ANTECIPACAO = "CIELO (ANTECIPAÇÃO)";

/** Grupo → contas sugeridas (o campo "conta" aceita outras). */
export const CATEGORIAS: [string, string[]][] = [
  [MERCADORIA, []],
  ["Contas de consumo", ["Energia elétrica", "Água e esgoto", "Gás", "Internet", "Telefone / celular"]],
  ["Imóvel", ["Aluguel", "IPTU", "Seguro do imóvel e estoque"]],
  ["Impostos", ["DAS – Simples Nacional", "INSS dos funcionários (repasse)", "INSS do pró-labore"]],
  ["Pessoal", ["Salários", "Pró-labore dos sócios", "Horas extras"]],
  ["Encargos trabalhistas", ["FGTS", "13º salário", "Férias", "Rescisão"]],
  ["Benefícios", ["Cesta básica", "VR domingos", "Vale-transporte"]],
  ["Serviços e sistemas", ["Contador (honorários)", "Sistema de retaguarda / PDV", "Sistema de ponto", "Aluguel das maquininhas", "Monitoramento / alarme / câmeras", "Dedetização", "Sacolas, embalagens e limpeza"]],
  ["Taxas e licenças", ["ECAD (música ambiente)", "Alvará", "Vigilância sanitária"]],
  ["Manutenção", ["Manutenção de refrigeração", "Manutenção de equipamentos", "Reforma / obras"]],
  ["Financeiro", ["Parcelas de empréstimos / financiamentos", "Parcelas de equipamentos", "Tarifas bancárias e IOF", "Taxas de cartão"]],
  ["Veículo", ["Combustível", "Manutenção do carro"]],
  ["Outras despesas", []],
];

export const NOMES_CATEGORIAS = CATEGORIAS.map(([c]) => c);
export const ehCategoria = (c: string) => NOMES_CATEGORIAS.includes(c);
export const ehMercadoria = (c: string | null | undefined) => !c || c === MERCADORIA;

/** "2026-11" → "nov/2026" */
export const mesCurto = (aaaamm: string) =>
  ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(aaaamm.slice(5, 7)) - 1] + "/" + aaaamm.slice(0, 4);
