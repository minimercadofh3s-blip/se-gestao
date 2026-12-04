// Navegação por mês (aaaa-mm).
const NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function mesValido(m: unknown, padrao: string): string {
  return typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : padrao;
}
export function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
/** "2026-12" → "Dezembro de 2026" */
export function nomeDoMes(mes: string): string {
  const n = NOMES[Number(mes.slice(5, 7)) - 1];
  return n[0].toUpperCase() + n.slice(1) + " de " + mes.slice(0, 4);
}
