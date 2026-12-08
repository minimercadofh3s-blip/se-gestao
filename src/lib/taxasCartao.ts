// Taxas da maquininha (Cielo, plano da loja, tela "Taxas e planos" em 08/12/2026), usadas para prever quanto do cartão
// cai de fato no banco. O fechamento do caixa não separa as bandeiras: vale a taxa de Visa e Mastercard (a maioria das vendas).
// Elo é um pouco mais cara (débito 1,39%, crédito à vista 2,15%): a diferença cabe na folga da conferência do saldo.
export const TAXAS_CARTAO = {
  debito: 0.0086,
  credito: 0.0163,
  /** Vale alimentação/refeição: taxa ainda não informada (as bandeiras de vale cobram à parte). */
  vale: 0,
};

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Quanto do débito vendido cai no banco. */
export const debitoLiquido = (v: number) => r2(v * (1 - TAXAS_CARTAO.debito));
/** Quanto do crédito e do vale vendidos cai no banco. */
export const creditoLiquido = (credito: number, vale: number) => r2(credito * (1 - TAXAS_CARTAO.credito) + vale * (1 - TAXAS_CARTAO.vale));
/** Folga da conferência: a mistura de bandeiras (Elo mais cara) e arredondamentos. 1% dos cartões, no mínimo R$ 10. */
export const folgaCartoes = (cartoes: number) => r2(Math.max(10, cartoes * 0.01));
