import "server-only";
// Open Finance pelo Pluggy (plano gratuito "Meu Pluggy": as próprias contas, até 5 conexões, atualiza a cada 24 h).
// As chaves ficam SÓ nas variáveis de ambiente da Vercel: PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_ID
// (o código da conexão do Itaú, que aparece no Meu Pluggy). Sem elas, o site continua com o extrato OFX.

const API = "https://api.pluggy.ai";

export type TransacaoBanco = { id: string; data: string; valor: number; descricao: string };
export type ContaBanco = { id: string; nome: string; numero: string; saldo: number | null };

export const openFinanceLigado = () => !!(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET && process.env.PLUGGY_ITEM_ID);

async function chave(): Promise<string> {
  const r = await fetch(API + "/auth", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({ clientId: process.env.PLUGGY_CLIENT_ID, clientSecret: process.env.PLUGGY_CLIENT_SECRET }),
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "As chaves do Pluggy não foram aceitas. Confira PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET na Vercel." : "O Pluggy não respondeu (" + r.status + ").");
  const j = (await r.json()) as { apiKey?: string };
  if (!j.apiKey) throw new Error("O Pluggy não devolveu a chave de acesso.");
  return j.apiKey;
}

async function pegar<T>(k: string, caminho: string): Promise<T> {
  const r = await fetch(API + caminho, { headers: { "X-API-KEY": k }, cache: "no-store" });
  if (!r.ok) throw new Error(r.status === 404 ? "Conexão não encontrada no Pluggy. Confira PLUGGY_ITEM_ID na Vercel." : "O Pluggy não respondeu (" + r.status + ").");
  return (await r.json()) as T;
}

type ContaPluggy = { id: string; type: string; subtype?: string; name?: string; number?: string; balance?: number | null };
type TransPluggy = { id: string; date: string; description?: string; descriptionRaw?: string | null; amount: number; type?: "DEBIT" | "CREDIT" };

/** A conta corrente da conexão e os lançamentos dela no período (aaaa-mm-dd). */
export async function extratoOpenFinance(de: string, ate: string): Promise<{ conta: ContaBanco; transacoes: TransacaoBanco[] }> {
  const k = await chave();
  const item = encodeURIComponent(process.env.PLUGGY_ITEM_ID!);
  const { results: contas } = await pegar<{ results: ContaPluggy[] }>(k, `/accounts?itemId=${item}&type=BANK`);
  const c = contas.find((x) => x.subtype === "CHECKING_ACCOUNT") ?? contas[0];
  if (!c) throw new Error("A conexão do Pluggy não tem conta corrente.");
  const transacoes: TransacaoBanco[] = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    const j = await pegar<{ results: TransPluggy[]; totalPages: number }>(k, `/transactions?accountId=${encodeURIComponent(c.id)}&from=${de}&to=${ate}&pageSize=500&page=${pagina}`);
    for (const t of j.results) {
      const valor = t.type === "DEBIT" ? -Math.abs(t.amount) : t.type === "CREDIT" ? Math.abs(t.amount) : t.amount;
      transacoes.push({ id: t.id, data: t.date.slice(0, 10), valor: Math.round(valor * 100) / 100, descricao: (t.descriptionRaw || t.description || "").replace(/\s+/g, " ").trim().toUpperCase() });
    }
    if (pagina >= (j.totalPages ?? 1)) break;
  }
  return { conta: { id: c.id, nome: c.name ?? "Conta corrente", numero: c.number ?? "", saldo: c.balance ?? null }, transacoes };
}

/**
 * Tira o que já está no site (de um OFX anexado antes): o mesmo dia e o mesmo valor contam como o mesmo lançamento,
 * porque o texto do Open Finance pode vir diferente do texto do OFX.
 */
export function soOsNovos<T extends { data: string; valor: number }>(vindos: T[], existentes: { data: string; valor: number }[]): T[] {
  const conta = new Map<string, number>();
  const k = (x: { data: string; valor: number }) => x.data + "|" + Number(x.valor).toFixed(2);
  for (const e of existentes) conta.set(k(e), (conta.get(k(e)) ?? 0) + 1);
  return vindos.filter((v) => {
    const n = conta.get(k(v)) ?? 0;
    if (n > 0) { conta.set(k(v), n - 1); return false; }
    return true;
  });
}
