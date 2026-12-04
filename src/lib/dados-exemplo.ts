// DADOS DE EXEMPLO
// Cópia das planilhas em 04/12/2026, igual ao protótipo aprovado.
// Servem só para montar as telas. Na próxima etapa estes números
// passam a vir do banco de dados (Supabase), separados por loja.
// Nomes de funcionários e gastos pessoais foram trocados por nomes
// genéricos: dados de pessoas não ficam no código (LGPD).

import { soma } from "./formato";

export const LOJA = {
  nome: "Mercado Esperança · Loja 2",
  razao: "Minimercado FH",
  cnpj: "52.557.495/0001-58",
  atualizado: "04/12 · 11:00",
  iniciais: "FH",
  banco: { nome: "Itaú Unibanco", agencia: "6664", conta: "99096-4" },
};

export const HOJE = 4; // dia de dezembro usado como "hoje" no exemplo
export const HOJE_TEXTO = "Sexta-feira, 04 de dezembro de 2026";
export const HOJE_DATA = new Date(2026, 11, 4);

/* ---------- Boletos de dezembro ---------- */
// [dia, fornecedor, documento, valor, forma, pago (1/0), observação]
export type Conta = [number, string, string, number, string, number, string];
export const contas: Conta[] = [
  [1, "Seara", "NF 8909697", 76.45, "Boleto", 1, ""], [1, "Veneza", "Pedido 9720", 1167.5, "Boleto", 1, ""],
  [2, "Souza", "NF 315872 · 2/3", 477.74, "Boleto", 1, ""], [2, "Souza", "NF 315873 · 2/2", 316.14, "Boleto", 1, ""], [2, "Kozzy", "NF 3380047 · 1/2", 184.77, "Boleto", 1, ""], [2, "Panco", "NF 5482604", 827.74, "Boleto", 1, ""], [2, "Broa de milho", "—", 28, "Sangria", 1, ""], [2, "Comercial Esperança", "NF 9764351", 549.84, "Boleto", 0, "Boleto será refeito"],
  [3, "Ave e Sabor", "NF 802576", 565.72, "Boleto", 1, ""], [3, "Coca-Cola", "NF 5200037", 1399.28, "Boleto", 1, ""], [3, "Torta", "—", 75, "Sangria", 1, ""],
  [4, "Veneza", "NF 9868", 1269.5, "Boleto", 0, ""], [4, "Atacadão", "NF 146512", 1249.46, "Boleto", 0, ""], [4, "Atacadão", "NF 146817", 999.4, "Boleto", 0, "Vencimento confirmado"], [4, "Canaã", "NF 2859", 549.85, "Boleto", 0, ""], [4, "Nova Presto", "NF 2821644", 534.82, "Boleto", 0, ""], [4, "Atacadão", "NF 146764", 490.8, "Boleto", 0, "Leite Parmalat"], [4, "SDB", "NF 1810727 · 3/3", 447.65, "Boleto", 0, ""], [4, "Maestro", "NF 293333", 402.26, "Boleto", 0, ""],
  [7, "Destro", "NF 4629431", 1734.54, "Boleto", 0, ""], [7, "Comercial Esperança", "NF 9771316", 851.08, "Boleto", 0, "Venc. sábado"], [7, "Panco", "NF 5484610", 393.38, "Boleto", 0, "Venc. sábado"], [7, "BRF", "NF 16901408", 188.98, "Boleto", 0, ""], [7, "Canaã", "NF 244645", 134.55, "Boleto", 0, "Venc. sábado"],
  [8, "Veneza", "NF 9931", 1451.5, "Boleto", 0, ""], [8, "Tagarelas", "NF 31828 · 1/3", 547.45, "Boleto", 0, ""], [8, "AAZ", "NF 385557", 399.96, "Boleto", 0, ""], [8, "Adilson", "NF 600", 378.69, "Boleto", 0, "Boleto Inter"], [8, "SDB", "NF 1824780 · 1/3", 327.84, "Boleto", 0, ""], [8, "3A", "Pedido 5", 268.3, "Boleto", 0, ""], [8, "Adilson", "NF 627", 247.97, "Boleto", 0, ""], [8, "Coca-Cola", "NF 5214343", 91.67, "Boleto", 0, ""],
  [9, "Canaã", "NF 3686", 918.43, "Boleto", 0, ""], [9, "Atacadão", "NF 146249", 614.52, "Boleto", 0, ""], [9, "AAZ", "NF 384700", 529.56, "Boleto", 0, ""], [9, "Souza", "NF 315872 · 3/3", 477.78, "Boleto", 0, ""], [9, "Convenção", "NF 2760855", 449.51, "Boleto", 0, "Boleto recalculado"], [9, "AAZ", "NF 385834", 211.86, "Boleto", 0, ""], [9, "Kozzy", "NF 3380047 · 2/2", 184.77, "Boleto", 0, ""],
  [10, "J Ovídio", "NF 623878", 608.61, "Boleto", 0, ""], [10, "Ave e Sabor", "NF 803482", 519.0, "Boleto", 0, ""], [10, "Dismax", "NF 1810940", 441.56, "Boleto", 0, ""], [10, "Ollea", "NF 757715", 306.06, "Boleto", 0, ""], [10, "Atacadão", "NF 146481", 191.28, "Boleto", 0, ""],
  [11, "Atacadão", "NF 146820", 1417.36, "Boleto", 0, ""], [11, "Nova Presto", "NF 2835007 · 1/2", 505.28, "Boleto", 0, ""], [11, "Atacadão", "NF 146761", 490.8, "Boleto", 0, ""], [11, "Maestro", "NF 293874", 402.25, "Boleto", 0, ""], [11, "Atacadão", "NF 146729", 290.7, "Boleto", 0, ""],
  [14, "Atacadão", "NF 147065", 828.4, "Boleto", 0, "Venc. sábado"], [14, "Seara", "NF 8927943", 510.07, "Boleto", 0, "Multa 8% após venc."],
  [15, "Tagarelas", "NF 31828 · 2/3", 547.45, "Boleto", 0, ""], [15, "Dental Fresh", "Pedido", 459.23, "Pix", 0, "Pix CNPJ"], [15, "Dismax", "NF 1812991", 356.8, "Boleto", 0, ""], [15, "SDB", "NF 1824780 · 2/3", 327.84, "Boleto", 0, ""],
  [16, "Atacadão", "NF 147887", 407.79, "Boleto", 0, ""], [16, "Adilson", "NF 636", 156.04, "Boleto", 0, ""],
  [18, "Nova Presto", "NF 2835007 · 2/2", 505.28, "Boleto", 0, ""], [19, "MAB", "Pedido 1307", 306, "Pix", 0, "Conferir prazo"],
  [22, "Tagarelas", "NF 31828 · 3/3", 547.46, "Boleto", 0, ""], [22, "SDB", "NF 1824780 · 3/3", 327.93, "Boleto", 0, ""], [23, "AAZ", "NF 386615", 502.92, "Boleto", 0, ""],
  [28, "Danvil", "Pedido 69", 1671.94, "Boleto", 0, "Venc. sábado"], [28, "Froneri", "NF 440001", 469.88, "Boleto", 0, "Venc. Natal"], [30, "AAZ", "NF 387548", 798.62, "Boleto", 0, ""],
];

export type Status = [string, string];
/** Etiqueta de status de um boleto: Pago, Atrasado, Vence hoje ou A vencer. */
export const statusConta = (c: Conta): Status =>
  c[5] ? ["Pago", "p-ok"] : c[0] < HOJE ? ["Atrasado", "p-bad"] : c[0] === HOJE ? ["Vence hoje", "p-warn"] : ["A vencer", "p-mute"];

export const totMes = soma(contas.map((c) => c[3]));
export const pago = soma(contas.filter((c) => c[5]).map((c) => c[3]));
export const hoje = contas.filter((c) => !c[5] && c[0] === HOJE);
export const atrasados = contas.filter((c) => !c[5] && c[0] < HOJE);
export const proximos = contas.filter((c) => !c[5] && c[0] > HOJE && c[0] <= 11);
export const totHoje = soma(hoje.map((c) => c[3]));

/* ---------- Fluxo de caixa ---------- */
// [data, dia, venda sistema, conferido, compras, sangria]
export const fluxo: [string, string, number, number, number, number][] = [
  ["01/12", "Ter", 4715.44, 4931.91, 1826.21, 16],
  ["02/12", "Qua", 4521.84, 4205.21, 6832.87, 255.25],
  ["03/12", "Qui", 4226.26, 4161.86, 594, 75],
];

/* ---------- Compras ---------- */
// [entrada, fornecedor, documento, valor, vencimento]
export const notas: [string, string, string, number, string][] = [
  ["01/12", "Destro", "NF 4629431", 1734.54, "07/12"], ["01/12", "Coca-Cola", "NF 5214343", 91.67, "08/12"], ["02/12", "Tagarelas", "NF 31828", 1642.36, "3x · 08, 15, 22/12"], ["02/12", "Veneza", "NF 9931", 1451.5, "08/12"], ["02/12", "SDB", "NF 1824780", 983.61, "3x · 08, 15, 22/12"], ["02/12", "Canaã", "NF 3686", 918.43, "09/12"], ["02/12", "Convenção", "NF 2760855", 449.51, "09/12"], ["02/12", "Atacadão", "NF 147887", 407.79, "16/12"], ["02/12", "Maestro", "NF 293874", 402.25, "11/12"], ["02/12", "Panco", "NF 5484610", 393.38, "07/12"], ["02/12", "Adilson", "NF 636", 156.04, "16/12"], ["02/12", "Broa de milho", "Sangria", 28, "02/12"], ["03/12", "AAZ", "NF 387548", 798.62, "30/12"], ["03/12", "Ave e Sabor", "NF 803482", 519.0, "10/12"], ["03/12", "Torta", "Sangria", 75, "03/12"],
];
// [fornecedor, dias de entrega, média semanal]
export const fixos: [string, string, number][] = [
  ["Veneza", "Ter, Sex", 2634.81], ["Coca-Cola", "Qui", 1115.07], ["Canaã (frios)", "Seg, Qua", 1014.49], ["Panco", "Seg, Ter", 783.15], ["Ave e Sabor", "Qui", 392.28], ["Maestro", "Sex", 379.18],
];

/* ---------- Vendas ---------- */
// [dia, data, faturamento, clientes, faturamento sem. anterior, clientes sem. anterior]
export const semana: [string, string, number | null, number | null, number, number][] = [
  ["Seg", "30/11", 6643.39, 254, 3604.69, 227], ["Ter", "01/12", 4715.44, 264, 4904.1, 290], ["Qua", "02/12", 4521.84, 285, 4323.12, 258], ["Qui", "03/12", 4226.26, 272, 4188.21, 268], ["Sex", "04/12", 1488.21, 89, 1416.65, 94], ["Sáb", "05/12", null, null, 4796.72, 212], ["Dom", "06/12", null, null, 3383.63, 175],
];
const cinco = semana.slice(0, 5);
export const semA = soma(cinco.map((r) => r[2] ?? 0));
export const semB = soma(cinco.map((r) => r[4]));
export const cliA = soma(cinco.map((r) => r[3] ?? 0));
export const cliB = soma(cinco.map((r) => r[5]));

/* ---------- Margem ---------- */
// [dia, margem real, itens com custo errado]
export const margem: [string, number, number][] = [
  ["09/11", 0.408, 16], ["10/11", 0.4054, 21], ["11/11", 0.4028, 16], ["12/11", 0.4233, 16], ["13/11", 0.4042, 13], ["14/11", 0.4335, 11], ["15/11", 0.4397, 7], ["16/11", 0.3977, 11], ["17/11", 0.4397, 12], ["18/11", 0.4305, 12], ["19/11", 0.4315, 12], ["20/11", 0.4483, 6], ["21/11", 0.426, 6], ["22/11", 0.4251, 6], ["23/11", 0.4246, 12], ["24/11", 0.4231, 17], ["25/11", 0.4269, 9], ["26/11", 0.4319, 11], ["27/11", 0.413, 13], ["28/11", 0.4098, 16], ["29/11", 0.4313, 7], ["30/11", 0.3799, 7], ["01/12", 0.4212, 12], ["02/12", 0.4254, 13], ["03/12", 0.4394, 7],
];
// [produto, unidade, quantidade, venda, custo, % da venda]
export const abc: [string, string, number, number, number, string][] = [
  ["Pão francês", "KG", 120.67, 2050.24, 784.38, "15,2%"], ["Mussarela fatiada", "KG", 12.97, 777.87, 382.57, "5,8%"], ["Mortadela Ouro fatiada", "KG", 10.68, 277.65, 202.98, "2,1%"], ["Pão de queijo recheado", "KG", 3.35, 200.8, 112.21, "1,5%"], ["Presunto fatiado", "KG", 4.09, 188.19, 84.17, "1,4%"], ["Bolo sabores", "UN", 10, 179.9, 103.5, "1,3%"], ["Leite integral Italac 1L", "UN", 28, 167.72, 113.68, "1,2%"], ["Pão de forma Panco 500g", "UN", 13, 142.87, 99.06, "1,1%"], ["Papel higiênico Deluxe 12un", "UN", 8, 111.92, 70, "0,8%"], ["Ovos c/30", "UN", 6, 107.94, 75.36, "0,8%"],
];
// [produto, etiqueta, classe da etiqueta, observação]
export const alertasProd: [string, string, string, string][] = [
  ["Steak Seara 100g", "Prejuízo", "p-bad", "Preço abaixo do custo"], ["Azeitona Rivoli 300g", "Custo errado", "p-warn", "Caixa lançada como unidade"], ["Assim Performance", "Custo errado", "p-warn", "Caixa lançada como unidade"], ["Tang 18g", "Custo errado", "p-warn", "Já avisado"], ["Espaguete Adria", "Custo errado", "p-warn", "Já avisado"],
];

/* ---------- Banco ---------- */
// [semana, período, saldo inicial, entradas, saídas, saldo final, boletos previstos, boletos pagos]
export const semConc: [string, string, number, number, number, number, number, number][] = [
  ["Semana 1", "02 a 08/11", 879.34, 16648.51, 16099.7, 1428.15, 10629.41, 10629.41], ["Semana 2", "09 a 15/11", 1428.15, 23196.59, 20575.5, 4049.24, 14874.12, 13534.03], ["Semana 3", "16 a 22/11", 4049.24, 18349.59, 22148.32, 250.51, 15264.7, 12655.03], ["Semana 4", "23 a 29/11", 250.51, 23087.35, 22152.19, 1185.67, 17354.45, 16872.73],
];
export const saidas: [string, number, string][] = [
  ["Boletos de fornecedores", 53691.2, "Empresa"], ["Despesas da loja", 9996.66, "Empresa"], ["Compras pagas no Pix", 7216.07, "Empresa"], ["Compras não lançadas", 2790, "Empresa"], ["Não identificado", 104.54, "A descobrir"],
];
// [semana, item, valor, o que fazer, status]
export const pendConc: [string, string, number, string, string][] = [
  ["Semana 4", "Maestro: R$ 542,38 saiu em 23/11 sem nota igual na base", 542.38, "Ver o boleto com o fornecedor", "Aberto"], ["Semana 4", "Adilson NF 549: marcado como pago, não saiu do banco", 464.6, "Confirmar se foi pago em dinheiro ou outra conta", "Aberto"], ["Semana 1", "Ceasa (Gouveia, Denis, Bruno, Carlos) de 03/11", 485, "Conferir com as compras do Ceasa de 31/10 e 03/11", "Aberto"], ["Semana 1", "PagueVeloz, pagamento de 04/11", 104.54, "Ver o comprovante no app do Itaú", "Aberto"], ["Semana 4", "Destro NF 4610474: saiu R$ 793,60, devolveu R$ 500 no Pix", 500, "Confirmado pelo gestor em 30/11", "Resolvido"], ["Semana 4", "Sierra e Tona (Ceasa): base dizia dinheiro, saiu Pix", 685, "Forma corrigida na base", "Resolvido"], ["Semana 2", "Veneza, pedidos 9077 e 9212", 1358.5, "Saíram em 16 e 17/11", "Resolvido"],
];
// [forma, valor, prazo, destino]
export const receb: [string, number, string, string][] = [
  ["Débito", 5530.39, "D+1 dia útil", "Itaú"], ["Crédito", 1887.3, "D+30", "Itaú"], ["Alimentação", 1515.26, "D+30", "Itaú"], ["Pix", 1700.27, "Na hora", "Itaú"], ["Dinheiro", 2440, "No caixa · paga fornecedores", "Caixa da loja"], ["Convênio", 225.76, "Fechamento mensal", "A receber"],
];
// [dia, semana, débito, crédito+vale, pix, entradas, boletos, outras saídas, compras fixas, saldo]
export const prevSaldo: [string, string, number, number, number, number, number, number, number, number][] = [
  ["04/12", "sex", 1609.42, 836.19, 522.83, 2968.44, 5943.74, 1294.29, 0, -2708.59], ["05/12", "sáb", 0, 0, 544.96, 544.96, 0, 0, 0, -2163.63], ["06/12", "dom", 0, 0, 461.21, 461.21, 0, 0, 0, -1702.42], ["07/12", "seg", 5544.44, 3208.06, 530.32, 9282.82, 3302.53, 1294.29, 0, 2983.58], ["08/12", "ter", 1923.05, 1154.26, 577.48, 3654.79, 3713.38, 1294.29, 0, 1630.7], ["09/12", "qua", 2094.06, 716.42, 553.77, 3364.25, 3386.43, 1294.29, 0, 314.23], ["10/12", "qui", 2008.08, 798.67, 517.57, 3324.33, 2066.51, 1294.29, 1023.4, -745.64], ["11/12", "sex", 1876.82, 1093.44, 522.83, 3493.09, 3106.39, 1294.29, 1573.08, -3226.31], ["12/12", "sáb", 0, 0, 544.96, 544.96, 0, 0, 0, -2681.35], ["13/12", "dom", 0, 0, 461.21, 461.21, 0, 0, 0, -2220.14],
];
export const OUTRAS = 1294.29;
export const SALDO = 1561;
export const DEBITO_ONTEM = 1609.42;
export const entNov = soma(semConc.map((s) => s[3]));
export const saiNov = soma(semConc.map((s) => s[4]));

/* ---------- Pendências do painel ---------- */
// [gravidade, título, descrição, valor, link]
export const pendencias: [string, string, string, string, string][] = [
  ["bad", "Semana de 07 a 13/12 sem saldo para compras", "Entrada prevista de débito + Pix de R$ 16.199,67 contra R$ 15.575,24 em boletos e R$ 2.596,48 de compras fixas.", "-R$ 1.972,05", "/banco/fluxo"],
  ["bad", "Saldo do banco fica negativo hoje", "Saldo no Itaú em 03/12: R$ 1.561,00. Boletos de hoje: R$ 5.943,74. Previsão: negativo até domingo e de novo a partir de 10/12.", "-R$ 2.708,59", "/banco/previsao"],
  ["bad", "Boleto atrasado: Comercial Esperança", "NF 9764351, venceu 02/12. Observação: boleto será refeito.", "R$ 549,84", "/boletos"],
  ["warn", "Nota sem lançamento no fluxo de caixa", "AAZ NF 387548 de 03/12 está na base de notas, mas não no fluxo.", "R$ 798,62", "/compras"],
  ["warn", "4 pendências na conciliação de novembro", "Maestro, Adilson, Ceasa e PagueVeloz ainda sem explicação.", "R$ 1.596,52", "/banco/conciliacao"],
];

/* ---------- Roteiro de compras de dezembro ---------- */
// [categoria, prazo, pagamento, tipo]
export const FORN: Record<string, [string, string, string, string]> = {
  "Veneza": ["Padaria", "7 dias", "Boleto", "Fixa"], "Coca-Cola": ["Bebidas", "7 dias", "Boleto", "Fixa"], "Canaã": ["Frios e carnes", "7 dias", "Boleto", "Fixa"], "Panco": ["Padaria", "7 dias", "Boleto", "Fixa"], "Maestro": ["Padaria", "10 dias", "Boleto", "Fixa"], "Ave e Sabor": ["Frios e carnes", "7 dias", "Boleto", "Fixa"], "Destro": ["Mercearia", "7 dias", "Boleto", "Variável"], "BRF / Seara": ["Frios e carnes", "7 dias", "Boleto", "Variável"], "Ambev / Convenção": ["Bebidas", "7 dias", "Boleto", "Variável"], "Pepsico": ["Doces e salgadinhos", "7 dias", "Boleto", "Variável"], "Bimbo": ["Padaria", "7 dias", "Boleto", "Variável"], "Atacadão": ["Mercearia", "14 dias", "Boleto", "14 dias"], "Souza / SDB / Sand": ["Mercearia", "14 dias ou parcelado", "Boleto", "14 dias"], "AAZ": ["Frios e carnes", "28 dias", "Boleto", "28 dias"], "Ceasa": ["Hortifrúti e ovos", "à vista", "Dinheiro do caixa", "À vista"], "Ovos (Volpe)": ["Hortifrúti e ovos", "à vista", "Dinheiro do caixa", "À vista"], "Yakult, tortas, broa e sacola": ["Outros", "à vista", "Sangria / dinheiro", "À vista"],
};
const ORD = ["Coca-Cola", "Canaã", "Panco", "Maestro", "Ave e Sabor", "Destro", "BRF / Seara", "Ambev / Convenção", "Pepsico", "Bimbo", "Atacadão", "Souza / SDB / Sand", "AAZ", "Ovos (Volpe)", "Yakult, tortas, broa e sacola"];
// [quando, fornecedor, comprar até, comprei (ou null), observação]
export type ItemRoteiro = [string, string, number, number | null, string];
export type SemanaRoteiro = { n: number; per: string; venc: string; nota: string; itens: ItemRoteiro[] };
const mk = (
  v1: [string, number], v2: [string, number], vals: number[], ceasa: number, ceq: string,
  comp: Record<string, number> = {}, obs: Record<string, string> = {},
): ItemRoteiro[] =>
  ([
    [v1[0], "Veneza", v1[1]], [v2[0], "Veneza", v2[1]],
    ...ORD.slice(0, 13).map((f, i) => ["Na semana", f, vals[i]]),
    [ceq, "Ceasa", ceasa], ["Na semana", "Ovos (Volpe)", vals[13]], ["Na semana", "Yakult, tortas, broa e sacola", vals[14]],
  ] as [string, string, number][]).map((r) => {
    const k = r[0] + "|" + r[1];
    return [r[0], r[1], r[2], comp[k] ?? null, obs[k] || ""];
  });
export const rot: SemanaRoteiro[] = [
  { n: 1, per: "Compras de 30/11 a 05/12", venc: "boletos de 7 dias vencem de 07 a 12/12", nota: "Semana da folha (dia 30): variáveis cortadas.", itens: mk(["ter. 01/12", 1250], ["sex. 04/12", 1250], [1350, 950, 600, 450, 500, 400, 400, 400, 300, 200, 700, 500, 400, 450, 500], 1800, "ter. 01/12 e sáb. 05/12",
    { "ter. 01/12|Veneza": 1451.5, "Na semana|Coca-Cola": 91.67, "Na semana|Canaã": 918.43, "Na semana|Panco": 393.38, "Na semana|Maestro": 402.25, "Na semana|Ave e Sabor": 519, "Na semana|Destro": 1734.54, "Na semana|BRF / Seara": 188.98, "Na semana|Ambev / Convenção": 449.51, "Na semana|Pepsico": 1642.36, "Na semana|Atacadão": 407.79, "Na semana|Souza / SDB / Sand": 983.61, "Na semana|AAZ": 798.62, "Na semana|Yakult, tortas, broa e sacola": 156.04 },
    { "ter. 01/12|Veneza": "Pedido 9931, vence 08/12", "Na semana|Destro": "NF 4629431, passou do limite", "Na semana|Pepsico": "Aqui entrou Tagarelas (doces), 3x de R$ 547,45", "Na semana|Souza / SDB / Sand": "SDB/Bate Forte, 3x", "Na semana|AAZ": "NF 387548, vence 30/12", "Na semana|Yakult, tortas, broa e sacola": "Adilson (sacolas), vence 16/12", "Na semana|Ambev / Convenção": "Convenção, boleto recalculado" }) },
  { n: 2, per: "Compras de 07 a 12/12", venc: "boletos de 7 dias vencem de 14 a 19/12", nota: "Reposição normal + começo do estoque de Natal.", itens: mk(["ter. 08/12", 1250], ["sex. 11/12", 1250], [1350, 950, 600, 450, 500, 600, 600, 500, 400, 200, 700, 500, 650, 450, 500], 1850, "ter. 08/12 e sáb. 12/12", {}, { "Na semana|Atacadão": "Natal: o que vencer dia 25 paga dia 28", "Na semana|AAZ": "Vence em janeiro" }) },
  { n: 3, per: "Compras de 14 a 19/12 · semana forte de Natal", venc: "boletos de 7 dias vencem de 21 a 26/12", nota: "Bebidas e frios para o Natal. Panettone só se faltar.", itens: mk(["ter. 15/12", 1450], ["sex. 18/12", 1450], [1550, 1090, 690, 520, 580, 600, 700, 700, 400, 200, 700, 500, 650, 650, 500], 2100, "ter. 15/12 e sáb. 19/12", {}, { "Na semana|Atacadão": "Pedir vencimento a partir de 04/01", "Na semana|Souza / SDB / Sand": "Pedir vencimento a partir de 04/01", "Na semana|AAZ": "Vence em janeiro" }) },
  { n: 4, per: "Compras de 21 a 26/12 · Natal na sexta", venc: "boletos de 7 dias vencem de 28/12 a 02/01", nota: "Ceasa reforçado na quarta 23/12. Veneza entrega na quinta 24/12 (confirmar).", itens: mk(["ter. 22/12", 1450], ["qui. 24/12", 1450], [1550, 1090, 690, 520, 580, 400, 600, 600, 300, 100, 700, 500, 400, 650, 500], 2200, "ter. 22/12 e qua. 23/12", {}, { "ter. 22/12|Veneza": "Natal: confirmar dia de entrega", "qui. 24/12|Veneza": "Natal: confirmar dia de entrega" }) },
  { n: 5, per: "Compras de 28/12 a 02/01 · Ano Novo na sexta", venc: "boletos vencem em janeiro", nota: "Réveillon: bebidas e frios. Compra enxuta, começo de janeiro é fraco.", itens: mk(["ter. 29/12", 1250], ["qui. 31/12", 1250], [1350, 950, 600, 450, 500, 400, 500, 700, 400, 200, 600, 400, 400, 450, 500], 1600, "ter. 29/12 e qua. 30/12", {}, { "Na semana|AAZ": "Vence em fevereiro" }) },
];

/* ---------- Funcionários (nomes genéricos) ---------- */
// [nome, função, horário, registrado, salário, horas extras, cesta, domingos, VR, 13º, férias, FGTS, custo total]
export const func: [string, string, string, number, number, number, number, number, number, number, number, number, number][] = [
  ["Operadora 1", "Operadora de loja", "13:40 às 22:00", 1, 1749, 267.62, 80, 2, 64, 168.05, 56.02, 179.26, 2563.94],
  ["Operadora 2", "Operadora de loja", "08:00 às 16:20", 0, 1749, 568.88, 80, 0, 0, 193.16, 64.39, 0, 2655.42],
  ["Operadora 3", "Operadora de loja", "08:00 às 16:20", 0, 1749, 0, 80, 0, 0, 145.75, 48.58, 0, 2023.33],
  ["Funcionário 4", "—", "—", 1, 1000, 130, 80, 2, 64, 94.17, 31.39, 100.44, 1500],
  ["Funcionária 5", "—", "—", 0, 1000, 101.81, 80, 3, 96, 91.82, 30.61, 0, 1400.23],
];

/* ---------- Pessoal (separado da empresa, descrições genéricas) ---------- */
export const retSem: [string, string, number][] = [
  ["Semana 1", "02 a 08/11", 750], ["Semana 2", "09 a 15/11", 3015.47], ["Semana 3", "16 a 22/11", 1225.58], ["Semana 4", "23 a 29/11", 2186.19],
];
export const retDet: [string, number][] = [
  ["Escola (mensalidade)", 650], ["Escola (mensalidade)", 720], ["Colégio (mensalidade)", 170.83], ["Colégio (mensalidade)", 163.3], ["Atacadão (compra para doação)", 282.06], ["Uber", 100], ["Transferência pessoal", 100],
];

/* ---------- DRE ---------- */
// [conta, out, nov, dez parcial, nível] nível 0=total, 1=grupo, 2=linha, 3=detalhe
export const DRE: [string, number, number, number, number][] = [
  ["Receita operacional bruta", 133436.37, 127213.79, 13463.54, 0], ["(−) Deduções (Simples Nacional)", -98.15, -83.09, 0, 2], ["Receita operacional líquida", 133338.22, 127130.7, 13463.54, 0],
  ["(−) Custo das mercadorias vendidas (CMV)", -83152.99, -78393.14, -9253.08, 1], ["Lucro bruto", 50185.23, 48737.56, 4210.46, 0],
  ["(−) Despesas operacionais", -22865.18, -30315.79, 181.69, 1], ["Despesas com vendas", -2492.66, -2887.45, 0, 2], ["Taxas de cartão e Pix", -876, -953.05, 0, 3], ["Aluguel das maquininhas", -256, -256, 0, 3], ["Sacolas e embalagens", -1360.66, -1678.4, 0, 3],
  ["Despesas com pessoal", -11715.69, -11369.94, 0, 2], ["Salários e horas extras", -9365.52, -8678.76, 0, 3], ["Encargos (FGTS e INSS)", -738.25, -1007.26, 0, 3], ["Provisões de 13º e férias", -923.92, -923.92, 0, 3], ["Benefícios (cesta, VR)", -688, -760, 0, 3],
  ["Ocupação (aluguel, IPTU, seguro)", -3802.34, -3802.34, 0, 2], ["Utilidades (energia, água, gás, internet)", -4422.9, -1584.98, 0, 2], ["Administrativas", -1198.83, -9312.07, 0, 2], ["Pró-labore dos sócios (com INSS)", 0, -8037.24, 0, 3], ["Contabilidade", -500, -750, 0, 3], ["Sistemas, monitoramento e outros", -698.83, -524.83, 0, 3],
  ["Sobra / falta de caixa e sangria", 767.24, -1359.01, 181.69, 2], ["EBITDA", 27320.05, 18421.77, 4392.15, 0], ["(−) Depreciação", -7.08, -13.75, -13.75, 2], ["(−) Despesas financeiras (juros e tarifas)", -3488.5, -1737.9, 0, 2], ["Resultado do mês (antes do IR)", 23824.47, 16670.12, 4378.4, 0],
];
// [categoria, custo, vencimento, valor]
export const CFIX: [string, string, string, number][] = [
  ["Pessoal", "Salários (base)", "Dia 15 e 30", 7247], ["Imóvel", "Aluguel", "Conforme contrato", 3500], ["Financeiro", "Parcelas de equipamentos", "Conforme contrato", 2550], ["Consumo", "Energia elétrica", "Dia 5", 2443], ["Serviços", "Sacolas e embalagens (Adilson)", "Na compra", 1360.66], ["Pessoal", "Horas extras + DSR", "Dia 30", 1068.31], ["Financeiro", "Taxas de cartão (Cielo e Rede)", "Nas vendas", 876], ["Encargos", "Provisão de 13º", "Nov/Dez", 692.94], ["Consumo", "Gás", "Na compra", 630], ["Serviços", "Contador", "Dia 5", 500], ["Benefícios", "Cesta básica", "Início do mês", 400], ["Impostos", "DAS (Simples Nacional)", "Dia 20", 350], ["Consumo", "Água e esgoto", "Dia 13", 310.79], ["Serviços", "Sistema de retaguarda / PDV", "Conforme contrato", 300], ["Encargos", "FGTS 8%", "Dia 20", 279.7], ["Serviços", "Aluguel das maquininhas", "Automático", 256], ["Encargos", "Provisão de 1/3 de férias", "Nas férias", 230.98], ["Benefícios", "VR domingos", "Conforme escala", 224], ["Imóvel", "IPTU", "Bimestral", 195], ["Serviços", "Monitoramento / câmeras", "Conforme contrato", 180], ["Imóvel", "Seguro do imóvel e estoque", "Dia 30", 107.34], ["Consumo", "Internet", "Conforme fatura", 100], ["Serviços", "Certificado digital (rateio)", "Anual", 20.83], ["Financeiro", "Tarifas bancárias e IOF", "Automático", 2.71],
];
// [categoria, out, nov]
export const BAL: [string, number, number][] = [
  ["Folha completa", 11473.77, 10736.28], ["Imóvel", 3802.34, 3802.34], ["Contas de consumo", 4422.9, 1584.98], ["Serviços e sistemas", 2794.66, 3188.4], ["Impostos", 340.07, 716.75], ["Financeiro", 4364.5, 2690.95], ["Outros", 0, 719.2], ["Anuais (rateio)", 20.83, 20.83],
];
