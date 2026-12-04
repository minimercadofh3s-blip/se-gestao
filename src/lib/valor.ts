/** Lê um valor digitado em reais: "1.234,56", "-1.234,56", "R$ 1234.56" → número com 2 casas. */
export function lerValor(txt: string): number {
  const t = txt.replace(/[R$\s]/g, "");
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Math.round(n * 100) / 100;
}
