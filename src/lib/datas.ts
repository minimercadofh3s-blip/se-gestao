// Datas no fuso de São Paulo e regra de dia útil.
// Regra: boleto que vence em fim de semana ou feriado é pago no próximo dia útil.

/** Feriados nacionais (aaaa-mm-dd). Carnaval, Sexta-feira Santa e Corpus Christi mudam a cada ano. */
const FERIADOS = new Set([
  // 2026
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-04-03", "2026-04-21", "2026-05-01", "2026-06-04",
  "2026-09-07", "2026-10-12", "2026-11-02", "2026-11-15", "2026-11-20", "2026-12-25",
  // 2027
  "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26", "2027-04-21", "2027-05-01", "2027-05-27",
  "2027-09-07", "2027-10-12", "2027-11-02", "2027-11-15", "2027-11-20", "2027-12-25",
]);

/** Data de hoje em São Paulo, no formato aaaa-mm-dd. */
export function hojeISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** Hora atual em São Paulo: dd/mm · hh:mm */
export function agoraTexto(): string {
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date());
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("day")}/${v("month")} · ${v("hour")}:${v("minute")}`;
}

const paraData = (iso: string) => new Date(iso + "T12:00:00Z");
const paraISO = (d: Date) => d.toISOString().slice(0, 10);

export function somarDias(iso: string, dias: number): string {
  const d = paraData(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return paraISO(d);
}

/** Feriado nacional? */
export const feriado = (iso: string) => FERIADOS.has(iso);

export function diaUtil(iso: string): boolean {
  const dia = paraData(iso).getUTCDay();
  return dia !== 0 && dia !== 6 && !FERIADOS.has(iso);
}

/** Próximo dia útil a partir da data (a própria data, se já for dia útil). */
export function proximoDiaUtil(iso: string): string {
  let d = iso;
  while (!diaUtil(d)) d = somarDias(d, 1);
  return d;
}

/** Dia útil anterior à data (sem contar a própria data). */
export function diaUtilAnterior(iso: string): string {
  let d = somarDias(iso, -1);
  while (!diaUtil(d)) d = somarDias(d, -1);
  return d;
}

/** Os próximos n dias úteis, começando pela própria data se ela for dia útil. */
export function proximosDiasUteis(iso: string, n: number): string[] {
  const dias: string[] = [];
  let d = proximoDiaUtil(iso);
  while (dias.length < n) { dias.push(d); d = proximoDiaUtil(somarDias(d, 1)); }
  return dias;
}

/** aaaa-mm-dd → dd/mm */
export const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
/** aaaa-mm-dd → dd/mm/aaaa */
export const ddmmaaaa = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMes = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1];

/** Data e hora em São Paulo: "04/12/2026 às 15:46" (ou null). */
export const quandoFoi = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", " às") : null;
