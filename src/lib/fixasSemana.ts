// Compras fixas da semana: os fornecedores que vêm toda semana, em dia certo (o dono define a lista).
// O valor previsto de cada um é a MÉDIA REAL POR SEMANA das notas dos 2 meses anteriores (pelo vencimento),
// só das notas pagas pelo banco (sangria e dinheiro não entram no teto). Quando a nota da semana chega, ela vale no lugar.
import type { Boleto } from "./dados";
import { somarDias } from "./datas";
import { chaveFornecedor } from "./planilhas/lerCompras";

export type FixaConfig = { nome: string; chaves: string[]; dias: string };
export type FixaMedia = FixaConfig & { semanal: number; desde: string; ate: string; notas: number };

/** Fixas de cada loja (pelo CNPJ). */
const FIXAS: Record<string, FixaConfig[]> = {
  "52.557.495/0001-58": [
    { nome: "Veneza", chaves: ["VENEZA"], dias: "terça e sexta" },
    { nome: "Coca-Cola", chaves: ["COCACOLA"], dias: "quinta" },
    { nome: "Canaã", chaves: ["CANAA"], dias: "sábado" },
    { nome: "Panco", chaves: ["PANCO"], dias: "quarta e sábado" },
    { nome: "AAZ", chaves: ["AAZ"], dias: "quarta" },
    { nome: "Maestro", chaves: ["MAESTRO"], dias: "terça ou quinta" },
    { nome: "Ave e Sabor", chaves: ["AVEESABOR"], dias: "quinta" },
    { nome: "Bimbo", chaves: ["BIMBO"], dias: "segunda" },
    { nome: "Ovos", chaves: ["OVOS", "VOLPE"], dias: "varia" },
    { nome: "Yakult", chaves: ["YAKULT"], dias: "terça, a cada 15 dias" },
    { nome: "Torta", chaves: ["TORTA"], dias: "quinta ou sexta" },
  ],
};

export const fixasDaLoja = (cnpj?: string | null): FixaConfig[] => (cnpj && FIXAS[cnpj]) || [];

/** Qual fixa é este fornecedor (ou null). */
export function qualFixa<T extends FixaConfig>(fixas: T[], fornecedor: string): T | null {
  const k = chaveFornecedor(fornecedor);
  return fixas.find((f) => f.chaves.some((c) => k.includes(c))) ?? null;
}

const pelaConta = (b: Boleto) => !["Sangria", "Dinheiro", "Cartão"].includes(b.forma);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Média por semana de cada fixa nos 2 meses antes do mês de `hoje`. Se o site não tem nota tão antiga, conta da primeira que tem. */
export function mediasDasFixas(fixas: FixaConfig[], boletos: Boleto[], hoje: string): FixaMedia[] {
  const y = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7)) - 2;
  const ini0 = m >= 1 ? `${y}-${String(m).padStart(2, "0")}-01` : `${y - 1}-${String(m + 12).padStart(2, "0")}-01`;
  const ate = somarDias(`${hoje.slice(0, 7)}-01`, -1);
  const doPeriodo = boletos.filter((b) => b.vencimento >= ini0 && b.vencimento <= ate);
  const primeira = doPeriodo.reduce((a, b) => (b.vencimento < a ? b.vencimento : a), ate);
  const desde = primeira > ini0 ? primeira : ini0;
  const semanas = Math.max(1, (Date.parse(ate) - Date.parse(desde)) / 864e5 + 1) / 7;
  return fixas.map((f) => {
    const l = doPeriodo.filter((b) => pelaConta(b) && b.valor > 0 && qualFixa([f], b.fornecedor));
    return { ...f, semanal: r2(l.reduce((s, b) => s + b.valor, 0) / semanas), desde, ate, notas: l.length };
  });
}
