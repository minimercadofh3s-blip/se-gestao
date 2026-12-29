// Comentários do fechamento que dependem de conta (dinheiro, sangria e diferença), no mesmo estilo das notas
// que o Claude deixava na planilha Fluxo de Caixa. Funções puras: rodam na tela e no servidor.

const r2 = (v: number) => Math.round(v * 100) / 100;
const n2 = (v: number) => Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = (v: number) => (v < 0 ? "−R$ " : "R$ ") + n2(v);
const sinal = (v: number) => (v > 0 ? "+R$ " : v < 0 ? "−R$ " : "R$ ") + n2(v);
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

export type TipoSangria = "compra" | "conta_variavel" | "a_receber" | "duvida";
export type Sangria = { valor: number; descricao: string; tipo: TipoSangria };

export const TIPOS_SANGRIA: [TipoSangria, string][] = [
  ["compra", "Compra de mercadoria"], ["conta_variavel", "Conta variável (gás, água, retirada…)"],
  ["a_receber", "A receber (cliente paga depois)"], ["duvida", "Não sei ainda"],
];
const DESTINO: Record<TipoSangria, string> = {
  compra: "lançada em Compras (Boletos e planilha de Compras), não em Conta variável",
  conta_variavel: "lançada em Conta variável",
  a_receber: "NÃO é despesa: valor a receber",
  duvida: "motivo a confirmar",
};

export function notaSangria(data: string, s: Sangria[]): string {
  if (!s.length) return `Sem sangria em ${ddmm(data)}.`;
  const total = r2(s.reduce((a, x) => a + x.valor, 0));
  return `Sangrias ${ddmm(data)} (total ${rs(total)}):\n` + s.map((x) => `- ${rs(x.valor)} – ${x.descricao} – ${DESTINO[x.tipo]}`).join("\n");
}

export function notaContaVariavel(data: string, s: Sangria[]): string {
  const cv = s.filter((x) => x.tipo === "conta_variavel");
  if (!cv.length) return "";
  return `Conta variável ${ddmm(data)} (pago pela sangria):\n` + cv.map((x) => `- ${rs(x.valor)} – ${x.descricao}`).join("\n");
}

/** Dinheiro: contado − suprimento × (dinheiro do sistema − sangria). */
export function notaDinheiro(data: string, contado: number, suprimento: number, sistema: number | null, sangria: number): string {
  const dinheiro = r2(contado - suprimento);
  const linhas = [suprimento > 0
    ? `Dinheiro ${ddmm(data)}: contado ${rs(contado)} (informado) − suprimento ${rs(suprimento)} (não é venda) = ${rs(dinheiro)}.`
    : `Dinheiro contado ${ddmm(data)}: ${rs(contado)} (informado).`];
  if (sistema !== null) {
    const esperado = r2(sistema - sangria);
    const d = r2(dinheiro - esperado);
    linhas.push(`Esperado: sistema ${rs(sistema)} − sangria ${rs(sangria)} = ${rs(esperado)}`);
    linhas.push(d === 0 ? "Dinheiro bateu." : `${d > 0 ? "SOBRA" : "FALTA"} de ${rs(Math.abs(d))} no dinheiro.`);
  }
  return linhas.join("\n");
}

/** Diferença em duas partes: dinheiro e cartões + Pix (sistema × máquinas). */
export function notaDiferenca(o: {
  conferido: number; sangria: number; venda: number; dinheiro: number; sistemaDinheiro: number | null;
  sistemaCartoes: number | null; maquinas: number | null; convenio?: number;
  /** O que temos, discriminado (ex.: Cielo, Pix, Laranjinha, dinheiro). */
  partes?: [string, number][];
  /** Quanto entrou de cada forma (débito, crédito, alimentação, Pix, dinheiro), só para mostrar no fim. */
  detalhe?: [string, number][];
}): string {
  const dif = r2(o.conferido + o.sangria - o.venda);
  const conv = o.convenio ?? 0;
  // Convênio o cliente paga depois: sai da venda (o que temos que ter) e do conferido (o que temos).
  const linhas = [
    dif === 0 ? "Caixa bateu (diferença zero)." : `${dif > 0 ? "SOBRA" : "FALTA"} de ${rs(Math.abs(dif))}`,
    conv > 0
      ? `Temos que ter: venda ${rs(o.venda)} − convênio ${rs(conv)}${o.sangria ? ` − sangrias ${rs(o.sangria)}` : ""} = ${rs(r2(o.venda - conv - o.sangria))}.\nTemos: ${o.partes?.length ? o.partes.filter(([t, v]) => v && t !== "sangria").map(([t, v]) => `${t} ${rs(v)}`).join(" + ") : "máquinas + Pix + dinheiro"} = ${rs(r2(o.conferido - conv))}.\nDiferença: ${sinal(dif)}.`
      : `Pela conta do total: (${rs(o.conferido)} conferido + ${rs(o.sangria)} sangria) − ${rs(o.venda)} venda = ${sinal(dif)}`,
  ];
  const det = (o.detalhe ?? []).filter(([, v]) => v);
  if (det.length) linhas.push("Por forma de pagamento:\n" + det.map(([t, v]) => `- ${t}: ${rs(v)}`).join("\n"));
  let dDin: number | null = null, dCar: number | null = null;
  if (o.sistemaDinheiro !== null) { dDin = r2(o.dinheiro - (o.sistemaDinheiro - o.sangria)); linhas.push(`Dinheiro: ${sinal(dDin)}.`); }
  if (o.sistemaCartoes !== null && o.maquinas !== null) {
    dCar = r2(o.maquinas - o.sistemaCartoes);
    linhas.push(`Cartões + voucher + Pix: sistema ${rs(o.sistemaCartoes)} x máquinas ${rs(o.maquinas)} = ${sinal(dCar)}.`);
  }
  if (dDin !== null && dCar !== null && Math.abs(dDin) > 20 && Math.abs(dCar) > 20 && Math.sign(dDin) !== Math.sign(dCar))
    linhas.push(dDin > 0
      ? "As duas diferenças se compensam: provavelmente venda paga em dinheiro e lançada como cartão no sistema."
      : "As duas diferenças se compensam: pode ter venda em dinheiro passada na máquina.");
  return linhas.join("\n");
}
