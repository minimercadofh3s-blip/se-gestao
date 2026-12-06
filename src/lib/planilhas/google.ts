import "server-only";
// Leitura das planilhas do Google com a conta de serviço "leitor" (e escrita, para espelhar no site o que é lançado).
// A chave fica só na variável de ambiente GOOGLE_SERVICE_ACCOUNT_JSON (Vercel), nunca no código.
import { createSign } from "node:crypto";
import { unstable_cache } from "next/cache";

type Conta = { client_email: string; private_key: string };
const tokens = new Map<string, { token: string; vale: number }>();
const LER = "https://www.googleapis.com/auth/spreadsheets.readonly";
const ESCREVER = "https://www.googleapis.com/auth/spreadsheets";

export class FaltaChaveGoogle extends Error {}

function conta(): Conta {
  const txt = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!txt) throw new FaltaChaveGoogle("Falta colocar a chave do Google na Vercel (GOOGLE_SERVICE_ACCOUNT_JSON).");
  try {
    const c = JSON.parse(txt) as Conta;
    if (!c.client_email || !c.private_key) throw new Error();
    return c;
  } catch {
    throw new FaltaChaveGoogle("A chave do Google na Vercel está incompleta: cole o arquivo JSON inteiro.");
  }
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

async function token(escopo = LER): Promise<string> {
  const g = tokens.get(escopo);
  if (g && g.vale > Date.now() + 60_000) return g.token;
  const c = conta();
  const agora = Math.floor(Date.now() / 1000);
  const corpo = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({
    iss: c.client_email, scope: escopo,
    aud: "https://oauth2.googleapis.com/token", iat: agora, exp: agora + 3600,
  }));
  const assinatura = createSign("RSA-SHA256").update(corpo).sign(c.private_key.replace(/\\n/g, "\n"));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: corpo + "." + b64(assinatura) }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error("O Google recusou a chave (" + r.status + "). Confira a chave colocada na Vercel.");
  const j = (await r.json()) as { access_token: string; expires_in: number };
  tokens.set(escopo, { token: j.access_token, vale: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}

async function pedir<T>(caminho: string): Promise<T> {
  const r = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + caminho, {
    headers: { authorization: "Bearer " + (await token()) },
    cache: "no-store",
  });
  if (r.status === 403 || r.status === 404) throw new Error("O leitor não tem acesso à planilha. Ela está na pasta SE Gestão compartilhada?");
  if (!r.ok) throw new Error("Não foi possível ler a planilha (" + r.status + ").");
  return (await r.json()) as T;
}

/** Nomes das abas da planilha. */
export async function abasDaPlanilha(id: string): Promise<string[]> {
  const j = await pedir<{ sheets: { properties: { title: string } }[] }>(id + "?fields=sheets.properties.title");
  return j.sheets.map((s) => s.properties.title);
}

export type Celula = string | number | boolean | undefined;

/** Valores de várias faixas: números vêm como número, datas como o texto que aparece na planilha.
 *  Com `formatado`, tudo vem como o texto que aparece na tela (R$, %, parênteses). */
export async function lerFaixas(id: string, faixas: string[], formatado = false): Promise<Celula[][][]> {
  if (!faixas.length) return [];
  const q = new URLSearchParams(formatado ? { valueRenderOption: "FORMATTED_VALUE" } : { valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "FORMATTED_STRING" });
  faixas.forEach((f) => q.append("ranges", f));
  const j = await pedir<{ valueRanges: { values?: Celula[][] }[] }>(id + "/values:batchGet?" + q.toString());
  return j.valueRanges.map((v) => v.values ?? []);
}

/** Escreve na planilha (POST no caminho dado, ex.: "<id>/values:batchUpdate"). Precisa da conta com acesso de Editor. */
export async function escreverGoogle<T = unknown>(caminho: string, corpo: unknown): Promise<T> {
  const r = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + caminho, {
    method: "POST",
    headers: { authorization: "Bearer " + (await token(ESCREVER)), "content-type": "application/json" },
    body: JSON.stringify(corpo),
    cache: "no-store",
  });
  if (r.status === 403) throw new Error("o site não tem permissão para editar a planilha (a pasta SE Gestão precisa estar compartilhada como Editor com o leitor-planilhas)");
  if (!r.ok) throw new Error("o Google recusou a escrita (" + r.status + ")");
  return (await r.json()) as T;
}

/** Abas da planilha com o número interno (sheetId), para apagar linhas. */
export async function abasComId(id: string): Promise<{ titulo: string; sheetId: number }[]> {
  const j = await pedir<{ sheets: { properties: { title: string; sheetId: number } }[] }>(id + "?fields=sheets.properties(title,sheetId)");
  return j.sheets.map((s) => ({ titulo: s.properties.title, sheetId: s.properties.sheetId }));
}

/** Notas (comentários) das células de várias faixas, por título da aba: notas[linha][coluna], contando da 1ª célula da faixa. */
export async function notasDasFaixas(id: string, faixas: string[]): Promise<Map<string, string[][]>> {
  const q = new URLSearchParams({ fields: "sheets.properties.title,sheets.data.rowData.values.note" });
  faixas.forEach((f) => q.append("ranges", f));
  const j = await pedir<{ sheets?: { properties: { title: string }; data?: { rowData?: { values?: { note?: string }[] }[] }[] }[] }>(id + "?" + q.toString());
  const r = new Map<string, string[][]>();
  for (const s of j.sheets ?? []) {
    const linhas = (s.data?.[0]?.rowData ?? []).map((l) => (l.values ?? []).map((c) => c.note ?? ""));
    if (linhas.some((l) => l.some(Boolean))) r.set(s.properties.title, linhas);
  }
  return r;
}

// ───────────── Cópia guardada (mais rápido) ─────────────
// As planilhas que o site só LÊ ficam guardadas por 5 minutos no cache do Next.js, que vale para todos os
// servidores da Vercel (a cópia na memória se perdia a cada servidor novo). O botão "Atualizar das planilhas"
// apaga essa cópia na hora (updateTag com TAG_PLANILHAS). Não usar para planilhas que o site também escreve.
export const TAG_PLANILHAS = "planilhas";
// "janela" (o bloco de 5 minutos em que estamos) entra na chave da cópia: mesmo que a renovação automática
// do cache falhe na Vercel, a cada 5 minutos a chave muda e a planilha é lida de novo. Nunca fica presa.
const janela = () => Math.floor(Date.now() / 300_000);
const faixasGuardadas = unstable_cache(
  async (id: string, faixas: string[], formatado: boolean, _janela: number) => lerFaixas(id, faixas, formatado),
  ["planilhas-faixas-v1"], { revalidate: 300, tags: [TAG_PLANILHAS] },
);
const abasGuardadas = unstable_cache(async (id: string, _janela: number) => abasDaPlanilha(id), ["planilhas-abas-v1"], { revalidate: 300, tags: [TAG_PLANILHAS] });

/** Igual a lerFaixas, com cópia guardada de 5 minutos (só para planilhas que o site não escreve). */
export function lerFaixasGuardado(id: string, faixas: string[], formatado = false): Promise<Celula[][][]> {
  return faixasGuardadas(id, faixas, formatado, janela());
}
/** Igual a abasDaPlanilha, com cópia guardada de 5 minutos. */
export function abasGuardado(id: string): Promise<string[]> {
  return abasGuardadas(id, janela());
}
