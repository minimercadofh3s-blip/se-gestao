import "server-only";
// Planilha do balanço (contagem de estoque da loja inteira). O site acrescenta as contagens na aba Contagem
// e lê de volta para mostrar o que já foi contado. Balanço novo: trocar o ID aqui.
import { escreverGoogle, lerFaixas } from "./google";

const PLANILHA_BALANCO: Record<string, { titulo: string; id: string }> = {
  "52.557.495/0001-58": { titulo: "Balanço Jan/2027", id: "1_X7XxZ06K-jdQUrDyAw6rIM3RR1PCS2lIRDmgLBuyYw" },
};

export const SETORES_BALANCO = ["Mercearia", "Bebidas", "Frios e laticínios", "Açougue", "Hortifruti", "Padaria", "Limpeza", "Higiene", "Bazar", "Depósito"];
export const UNIDADES_BALANCO = ["UN", "CX", "FD", "KG"];

/** Uma linha da aba Contagem. `linha` é o número da linha na planilha (para apagar). */
export type Contado = { linha: number; data: string; setor: string; codigo: string; produto: string; qtd: number; un: string; quem: string; lancado: boolean; obs: string };

export function planilhaDoBalanco(cnpj: string | null) {
  return cnpj ? PLANILHA_BALANCO[cnpj] ?? null : null;
}

const txt = (v: unknown) => String(v ?? "").trim();
const numero = (v: unknown) => (typeof v === "number" ? v : Number(txt(v).replace(/\./g, "").replace(",", ".")) || 0);

export async function lerBalanco(id: string): Promise<Contado[]> {
  const [linhas] = await lerFaixas(id, ["Contagem!A2:I5000"]);
  return linhas
    .map((l, i) => ({ linha: i + 2, data: txt(l[0]), setor: txt(l[1]), codigo: txt(l[2]), produto: txt(l[3]), qtd: numero(l[4]), un: txt(l[5]), quem: txt(l[6]), lancado: l[7] === true || txt(l[7]).toUpperCase() === "TRUE", obs: txt(l[8]) }))
    .filter((c) => c.codigo || c.produto);
}

export async function acrescentarContagem(id: string, c: Omit<Contado, "linha" | "lancado">) {
  // O código vai com apóstrofo para não virar número (zeros à esquerda e 13 dígitos ficam como estão)
  const linha = [c.data, c.setor, c.codigo ? "'" + c.codigo : "", c.produto, c.qtd, c.un, c.quem, false, c.obs];
  await escreverGoogle(`${id}/values/${encodeURIComponent("Contagem!A:I")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: [linha] });
}

export async function apagarContagem(id: string, linha: number) {
  await escreverGoogle(`${id}/values:batchClear`, { ranges: [`Contagem!A${linha}:G${linha}`, `Contagem!I${linha}`] });
}
