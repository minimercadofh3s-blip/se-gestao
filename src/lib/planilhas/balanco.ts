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
    .map((l, i) => ({ linha: i + 2, data: txt(l[0]), setor: txt(l[1]), codigo: txt(l[2]), produto: txt(l[3]), qtd: numero(l[4]), un: txt(l[5]), quem: txt(l[6]), obs: txt(l[7]), lancado: l[8] === true || /^(SIM|TRUE)$/i.test(txt(l[8])) }))
    .filter((c) => c.codigo || c.produto);
}

export async function acrescentarContagem(id: string, c: Omit<Contado, "linha" | "lancado">) {
  // O código vai com apóstrofo para não virar número (zeros à esquerda e 13 dígitos ficam como estão)
  // Só A:H: a coluna I ("Lançado no sistema?" = SIM) é marcada depois, quando passar para o sistema.
  // Nada de caixinha de seleção na planilha: ela enche a coluna de FALSE e o "acrescentar" iria parar na última linha.
  const linha = [c.data, c.setor, c.codigo ? "'" + c.codigo : "", c.produto, c.qtd, c.un, c.quem, c.obs];
  await escreverGoogle(`${id}/values/${encodeURIComponent("Contagem!A:H")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: [linha] });
}

/** Confere se a linha ainda é a mesma contagem (alguém pode ter mexido na planilha no meio-tempo). */
async function conferirLinha(id: string, linha: number, codigo: string) {
  const [[l = []]] = await lerFaixas(id, [`Contagem!C${linha}:D${linha}`]);
  if (txt(l[0]) !== codigo && !(codigo === "" && txt(l[1]))) throw new Error("Essa linha mudou na planilha. Atualize a página e tente de novo.");
}

export async function apagarContagem(id: string, linha: number, codigo: string) {
  await conferirLinha(id, linha, codigo);
  await escreverGoogle(`${id}/values:batchClear`, { ranges: [`Contagem!A${linha}:H${linha}`] });
}

export async function editarContagem(id: string, linha: number, codigoAntes: string, c: { setor: string; codigo: string; produto: string; qtd: number; un: string; obs: string }) {
  await conferirLinha(id, linha, codigoAntes);
  await escreverGoogle(`${id}/values:batchUpdate`, {
    valueInputOption: "USER_ENTERED",
    data: [
      { range: `Contagem!B${linha}:F${linha}`, values: [[c.setor, c.codigo ? "'" + c.codigo : "", c.produto, c.qtd, c.un]] },
      { range: `Contagem!H${linha}`, values: [[c.obs]] },
    ],
  });
}
