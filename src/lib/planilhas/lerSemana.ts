// Lê as abas "SEMANA 1..5" das planilhas de Compras de cada mês.
// Em cima: as compras de cada dia (segunda a sábado), com fornecedor, vencimento (ou forma: dinheiro, Pix...) e valor.
// Embaixo (depois da linha "SEG TER QUA..."): o que vence em cada dia da semana seguinte.
import type { Celula } from "./google";
import { normal } from "./lerCompras";

/** `site`: compra que veio de nota fiscal marcada como Chegou no site (dá para ajustar a chegada e os boletos). */
export type CompraSite = { chave: string; /** valor cheio da nota (a compra vale o total dos boletos, se teve desconto) */ valorNota: number; chegou: string; emissao: string; boletos: { id: string; vencimento: string; valor: number; pago: boolean }[]; semBoleto: boolean };
/** `manual`: compra lançada à mão em Boletos (o dia em que chegou dá para mudar na grade). */
export type CompraDia = { fornecedor: string; venc: string; valor: number; aVista: boolean; nota?: string; site?: CompraSite; manual?: { id: string; dia: string } };
export type DiaSemana = { data: string; compras: CompraDia[] };
export type DiaVence = { data: string; itens: { fornecedor: string; valor: number; nota?: string }[] };
export type SemanaCompras = { aba: string; segunda: string; dias: DiaSemana[]; vence: DiaVence[] };

const MES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const iso = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10);
export const mais = (d: string, n: number) => { const [a, m, dd] = d.split("-").map(Number); return iso(a, m, dd + n); };

/** "23/11", "07/12/2026", "24-nov.", "2-dez." → aaaa-mm-dd. O ano vem do mês da planilha (aaaa-mm). */
export function dataCurta(v: Celula, mesPlanilha: string): string | null {
  const t = normal(v).replace(/\.$/, "");
  let d: number, m: number, a: number | null = null;
  let x = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(t);
  if (x) { d = +x[1]; m = +x[2]; if (x[3]) a = +(x[3].length === 2 ? "20" + x[3] : x[3]); }
  else if ((x = /^(\d{1,2})[-\s/]?([A-Z]{3})/.exec(t))) { d = +x[1]; m = MES.indexOf(x[2]) + 1; if (!m) return null; }
  else return null;
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  if (a == null) {
    const [ap, mp] = mesPlanilha.split("-").map(Number);
    a = ap + (m - mp > 6 ? -1 : mp - m > 6 ? 1 : 0);
  }
  return iso(a, m, d);
}

export function valor(v: Celula): number {
  if (typeof v === "number") return v;
  let t = String(v ?? "").replace(/R\$|\s/g, "");
  if (!t || t === "-") return 0;
  const neg = /^-|^\(.*\)$/.test(t);
  t = t.replace(/[()-]/g, "");
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? (neg ? -n : n) : 0;
}

/** Compra paga na hora (não gera boleto): dinheiro, Pix, sangria, cartão, à vista. */
export const ehAVista = (venc: string) => /^(DINHEIRO|PIX|SANGRIA|CARTAO|A VISTA|ESPECIE|DEBITO|CREDITO)/.test(normal(venc));

/** Lê uma aba SEMANA. `mes` = mês da planilha (aaaa-mm). Devolve null se a aba estiver vazia. */
export function lerAbaSemana(aba: string, mes: string, linhas: Celula[][]): SemanaCompras | null {
  const cel = (r: number, c: number) => linhas[r]?.[c];
  const txt = (r: number, c: number) => String(cel(r, c) ?? "").trim();
  const seg = linhas.findIndex((l) => normal(l?.[0]) === "SEG");
  const fimTopo = seg > 0 ? seg - 1 : linhas.length; // a linha antes de "SEG" é a dos totais
  // segunda-feira: primeira data que aparecer na linha 2 (coluna do dia d = 4·d), voltando d dias
  let segunda: string | null = null;
  for (let d = 0; d < 6 && !segunda; d++) {
    const x = dataCurta(cel(1, 4 * d), mes);
    if (x) segunda = mais(x, -d);
  }
  if (!segunda) return null;
  const dias: DiaSemana[] = [];
  for (let d = 0; d < 6; d++) {
    const compras: CompraDia[] = [];
    for (let r = 1; r < fimTopo; r++) {
      const fornecedor = txt(r, 4 * d + 1);
      const v = valor(cel(r, 4 * d + 3));
      if (!fornecedor || !v) continue;
      const venc = txt(r, 4 * d + 2);
      compras.push({ fornecedor, venc, valor: v, aVista: ehAVista(venc) });
    }
    dias.push({ data: mais(segunda, d), compras });
  }
  const vence: DiaVence[] = [];
  if (seg > 0) {
    const ini = seg + 2; // pula "SEG..." e o cabeçalho "DATA RECEBIVEIS FORNECEDOR VALOR"
    for (let d = 0; d < 6; d++) {
      const itens: { fornecedor: string; valor: number }[] = [];
      for (let r = ini; r < linhas.length; r++) {
        const fornecedor = txt(r, 4 * d + 2);
        const v = valor(cel(r, 4 * d + 3));
        if (fornecedor && v) itens.push({ fornecedor, valor: v });
      }
      vence.push({ data: dataCurta(cel(ini, 4 * d), mes) ?? mais(segunda, 7 + d), itens });
    }
  }
  return { aba, segunda, dias, vence };
}

/** "CEASA - GOUVEIA", "ATACADAO (NF 147065)", "Ovos (Volpe)" → nome do fornecedor para somar ("CEASA", "ATACADAO", "OVOS"). */
export function grupoFornecedor(nome: string): string {
  const t = normal(nome).replace(/\(.*?\)/g, "").split(/ - | – /)[0].replace(/\s+\d+\/\d+$/, "").replace(/\s+(NF|PEDIDO|ORC)\b.*$/, "").trim();
  return t || normal(nome);
}

/** "SDB (NF 1824780) 3x" → { nome: "SDB 3x", detalhe: "NF 1824780" }: o nome fica limpo e o detalhe vai para a linha de baixo. */
export function separarFornecedor(f: string): { nome: string; detalhe: string } {
  const m = /^(.*?)\s*\((.*)\)(.*)$/.exec(f.trim());
  return m ? { nome: (m[1] + m[3]).trim() || f, detalhe: m[2].trim() } : { nome: f.trim(), detalhe: "" };
}
