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
export type Contado = { linha: number; data: string; setor: string; codigo: string; produto: string; qtd: number; un: string; quem: string; lancado: boolean; obs: string; hora: string };

export function planilhaDoBalanco(cnpj: string | null) {
  return cnpj ? PLANILHA_BALANCO[cnpj] ?? null : null;
}

const txt = (v: unknown) => String(v ?? "").trim();
const numero = (v: unknown) => (typeof v === "number" ? v : Number(txt(v).replace(/\./g, "").replace(",", ".")) || 0);

export async function lerBalanco(id: string): Promise<Contado[]> {
  const [linhas] = await lerFaixas(id, ["Contagem!A2:J5000"]);
  return linhas
    .map((l, i) => ({ linha: i + 2, data: txt(l[0]), setor: txt(l[1]), codigo: txt(l[2]), produto: txt(l[3]), qtd: numero(l[4]), un: txt(l[5]), quem: txt(l[6]), obs: txt(l[7]), lancado: l[8] === true || /^(SIM|TRUE)$/i.test(txt(l[8])), hora: txt(l[9]) }))
    .filter((c) => c.codigo || c.produto);
}

export async function acrescentarContagem(id: string, c: Omit<Contado, "linha" | "lancado">) {
  // O código vai com apóstrofo para não virar número (zeros à esquerda e 13 dígitos ficam como estão)
  // A coluna I ("Lançado no sistema?" = SIM) vai vazia: é marcada depois, quando passar para o sistema.
  // Nada de caixinha de seleção na planilha: ela enche a coluna de FALSE e o "acrescentar" iria parar na última linha.
  // J = hora da contagem: no lançamento, desconta o que vendeu depois dessa hora.
  const linha = [c.data, c.setor, c.codigo ? "'" + c.codigo : "", c.produto, c.qtd, c.un, c.quem, c.obs, "", c.hora ? "'" + c.hora : ""];
  await escreverGoogle(`${id}/values/${encodeURIComponent("Contagem!A:J")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: [linha] });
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

// ── Mandar para o sistema ──
// O botão junta as contagens por produto (mesmo código e unidade = um total só) e grava na aba "Para o sistema".
// Dali as quantidades são lançadas no retaguarda; cada produto lançado fica com SIM na coluna G.
export type ParaSistema = { codigo: string; produto: string; un: string; qtd: number; setores: string; aviso: string };

export function juntarPorProduto(itens: Contado[]): ParaSistema[] {
  const mapa = new Map<string, ParaSistema & { set: Set<string> }>();
  for (const c of itens) {
    const chave = (c.codigo || "#" + c.produto.toUpperCase()) + "|" + (c.un || "UN");
    const j = mapa.get(chave) ?? { codigo: c.codigo, produto: c.produto, un: c.un || "UN", qtd: 0, setores: "", aviso: "", set: new Set<string>() };
    j.qtd = Math.round((j.qtd + c.qtd) * 1000) / 1000;
    if (!j.produto && c.produto) j.produto = c.produto;
    if (c.setor) j.set.add(c.setor);
    mapa.set(chave, j);
  }
  const lista = [...mapa.values()];
  const unsPorCodigo = new Map<string, number>();
  for (const j of lista) if (j.codigo) unsPorCodigo.set(j.codigo, (unsPorCodigo.get(j.codigo) ?? 0) + 1);
  return lista
    .map(({ set, ...j }) => ({
      ...j,
      setores: [...set].join(", "),
      aviso: !j.codigo ? "Sem código: lançar procurando pelo nome" : (unsPorCodigo.get(j.codigo) ?? 0) > 1 ? "Contado em unidades diferentes: conferir" : "",
    }))
    .sort((a, b) => (a.produto || a.codigo).localeCompare(b.produto || b.codigo, "pt-BR"));
}

const chaveEnvio = (codigo: string, produto: string, un: string) => (codigo || "#" + produto.toUpperCase()) + "|" + un;

export async function gravarParaSistema(id: string, lista: ParaSistema[], quando: string) {
  // Quem já foi lançado com a mesma quantidade continua SIM; se a quantidade mudou, volta a ficar pendente.
  const [antes] = await lerFaixas(id, ["'Para o sistema'!A2:G3000"]);
  const jaLancado = new Set(antes.filter((l) => /^SIM$/i.test(txt(l[6]))).map((l) => chaveEnvio(txt(l[0]), txt(l[1]), txt(l[2])) + "|" + numero(l[3])));
  const linhas = lista.map((j) => [j.codigo ? "'" + j.codigo : "", j.produto, j.un, j.qtd, j.setores, quando, jaLancado.has(chaveEnvio(j.codigo, j.produto, j.un) + "|" + j.qtd) ? "SIM" : "", j.aviso]);
  await escreverGoogle(`${id}/values:batchClear`, { ranges: ["'Para o sistema'!A2:H3000"] });
  if (linhas.length) await escreverGoogle(`${id}/values/${encodeURIComponent("'Para o sistema'!A2")}?valueInputOption=USER_ENTERED`, { values: linhas });
}

export type EnvioSistema = { enviadoEm: string; produtos: number; lancados: number; semCodigo: number; conferir: number };

export async function lerParaSistema(id: string): Promise<EnvioSistema | null> {
  const [linhas] = await lerFaixas(id, ["'Para o sistema'!A2:H3000"]);
  const l = linhas.filter((x) => txt(x[0]) || txt(x[1]));
  if (!l.length) return null;
  return {
    enviadoEm: txt(l[0][5]),
    produtos: l.length,
    lancados: l.filter((x) => /^SIM$/i.test(txt(x[6]))).length,
    semCodigo: l.filter((x) => !txt(x[0])).length,
    conferir: l.filter((x) => txt(x[7]).startsWith("Contado em")).length,
  };
}
