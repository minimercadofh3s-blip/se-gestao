// Quadros do Painel que dá para esconder (Configurações › Quadros do Painel). Vale só para o aparelho.
export const QUADROS_PAINEL: [string, string][] = [
  ["clientes", "Clientes e ticket do mês"],
  ["metas", "Metas do mês"],
  ["capacidade", "Capacidade de pagamento"],
  ["hora", "Venda de hoje, hora a hora"],
  ["vendas", "Vendas e margem"],
  ["dinheiro", "Dinheiro e contas"],
  ["graficos", "Gráficos (14 dias, formas, saldo, pagamentos)"],
  ["pendencias", "Pendências"],
];
export const COOKIE_QUADROS = "pref_painel_ocultos";
/** "metas,hora" → ["metas","hora"], só com ids conhecidos. */
export const lerOcultos = (v: string | undefined) => (v ?? "").split(",").filter((x) => QUADROS_PAINEL.some(([id]) => id === x));
