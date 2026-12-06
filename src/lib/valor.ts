/** Lê um valor digitado em reais: "1.234,56", "-1.234,56", "R$ 1234.56" → número com 2 casas. */
export function lerValor(txt: string): number {
  const t = txt.replace(/[R$\s]/g, "");
  // "1.234,56" e "140.000" (ponto separando milhar) viram 1234.56 e 140000; "12.5" continua 12.5.
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t);
  return Math.round(n * 100) / 100;
}
