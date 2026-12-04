// Transforma a aba BASE DE NOTAS das planilhas "Compras Santo André <mês>" em boletos.
// Usa o título de cada coluna (linha 1). Cada planilha mensal é "dona" dos vencimentos do seu mês
// em diante, até o mês da planilha seguinte; assim a nota trazida de um mês para o outro não duplica.
import type { Celula } from "./google";

export type LinhaNota = {
  fornecedor: string;
  documento: string;
  valor: number;
  vencimento: string; // aaaa-mm-dd
  pagarEm: string | null;
  forma: "Boleto" | "Pix" | "Sangria" | "Dinheiro" | "Cartão" | "À vista";
  pago: boolean;
  observacao: string;
};

export const normal = (s: Celula) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** Fornecedor só com letras e números: "Coca-Cola" e "COCA COLA" viram "COCACOLA". */
export const chaveFornecedor = (s: string) => normal(s).replace(/[^A-Z0-9]/g, "");

/** "04/12/2026", "4/12/26", número de série do Sheets ou "2026-12-04" → "2026-12-04". */
export function lerData(v: Celula): string | null {
  if (typeof v === "number" && v > 20000 && v < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
  }
  const t = String(v ?? "").trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t);
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

function numero(v: Celula): number {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/R\$|\s/g, "");
  if (!t || t === "-") return 0;
  return Number(t.replace(/\./g, "").replace(",", "."));
}

const sim = (v: Celula) => v === true || ["TRUE", "SIM", "S", "PAGO", "VERDADEIRO", "X", "OK"].includes(normal(v));

function forma(v: Celula): LinhaNota["forma"] {
  const t = normal(v);
  if (t.startsWith("PIX")) return "Pix";
  if (t.startsWith("SANGRIA")) return "Sangria";
  if (t.startsWith("DINHEIRO") || t === "ESPECIE") return "Dinheiro";
  if (t.startsWith("CARTAO")) return "Cartão";
  if (t.startsWith("A VISTA")) return "À vista";
  return "Boleto";
}

/** Lê a aba BASE DE NOTAS. Linhas sem fornecedor, valor ou vencimento ficam de fora (com aviso). */
export function lerBaseDeNotas(linhas: Celula[][]): { notas: LinhaNota[]; avisos: string[] } {
  const cab = (linhas[0] ?? []).map(normal);
  const acha = (...nomes: string[]) => cab.findIndex((t) => nomes.some((n) => t === n || t.startsWith(n)));
  const c = {
    fornecedor: acha("FORNECEDOR"), nota: acha("N DA NOTA", "Nº DA NOTA", "NO DA NOTA", "NOTA"), valor: acha("VALOR"),
    venc: acha("VENCIMENTO"), pagarEm: acha("PAGAR EM"), forma: acha("FORMA"), pago: acha("PAGO"), obs: acha("OBSERVACAO"),
  };
  if (c.fornecedor < 0 || c.valor < 0 || c.venc < 0) return { notas: [], avisos: ["a aba BASE DE NOTAS não tem as colunas FORNECEDOR, VALOR e VENCIMENTO"] };

  const notas: LinhaNota[] = [];
  const avisos: string[] = [];
  linhas.slice(1).forEach((l, i) => {
    const fornecedor = String(l[c.fornecedor] ?? "").trim();
    const valor = Math.round(numero(l[c.valor]) * 100) / 100;
    const vencimento = lerData(l[c.venc]);
    if (!(valor > 0) && (!fornecedor || numero(l[c.valor]) === 0)) return; // linha vazia ou bonificação (R$ 0,00)
    if (!fornecedor || !(valor > 0) || !vencimento) {
      avisos.push(`linha ${i + 2}${fornecedor ? " (" + fornecedor + ")" : ""}: falta fornecedor, valor ou vencimento`);
      return;
    }
    const pagarEm = c.pagarEm >= 0 ? lerData(l[c.pagarEm]) : null;
    notas.push({
      fornecedor, valor, vencimento, pagarEm,
      documento: c.nota >= 0 ? String(l[c.nota] ?? "").trim() : "",
      forma: c.forma >= 0 ? forma(l[c.forma]) : "Boleto",
      pago: c.pago >= 0 ? sim(l[c.pago]) : false,
      observacao: c.obs >= 0 ? String(l[c.obs] ?? "").trim() : "",
    });
  });
  return { notas, avisos };
}

export type NotaComChave = LinhaNota & { chave: string; hash: string };

/**
 * Junta as planilhas mensais (ordem: mês mais antigo primeiro) e dá a cada nota uma chave estável:
 * fornecedor | nota | valor | nº da parcela igual (ordenado pelo vencimento).
 * Assim, se o vencimento mudar na planilha, o mesmo boleto é atualizado (não cria outro).
 */
export function juntarMeses(meses: { mes: string; notas: LinhaNota[] }[]): NotaComChave[] {
  const ordenados = [...meses].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  const todas: LinhaNota[] = [];
  ordenados.forEach((m, i) => {
    const desde = i === 0 ? "0000-00-00" : m.mes + "-01";
    const ate = i === ordenados.length - 1 ? "9999-99-99" : ordenados[i + 1].mes + "-01";
    todas.push(...m.notas.filter((n) => n.vencimento >= desde && n.vencimento < ate));
  });
  todas.sort((a, b) => (a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0));
  const contagem = new Map<string, number>();
  return todas.map((n) => {
    const base = [chaveFornecedor(n.fornecedor), n.documento.replace(/\D/g, ""), n.valor.toFixed(2)].join("|");
    const k = contagem.get(base) ?? 0;
    contagem.set(base, k + 1);
    const hash = [n.fornecedor, n.documento, n.valor.toFixed(2), n.vencimento, n.pagarEm ?? "", n.forma, n.pago ? 1 : 0, n.observacao].join("|");
    return { ...n, chave: base + "|" + k, hash };
  });
}
