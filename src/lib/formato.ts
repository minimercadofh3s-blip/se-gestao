// Formatação no padrão brasileiro: R$ 1.234,56, 12,3% e dd/mm.

export const num = (v: number, casas: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Valor em reais: R$ 1.234,56 (negativo vira -R$ 1.234,56). */
export const brl = (v: number) => (v < 0 ? "-" : "") + "R$ " + num(Math.abs(v), 2);

/** Variação com sinal: +12,3% / -4,5%. */
export const pct = (v: number, casas = 1) => (v > 0 ? "+" : "") + num(v * 100, casas) + "%";

/** Porcentagem simples: 12,3%. */
export const pc = (v: number, casas = 1) => num(v * 100, casas) + "%";

export const soma = (a: number[]) => a.reduce((s, x) => s + x, 0);

/** Dia de dezembro no formato dd/mm. */
export const dd = (d: number) => String(d).padStart(2, "0") + "/12";
