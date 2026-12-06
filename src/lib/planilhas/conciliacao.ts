import "server-only";
// Planilhas de Conciliação Bancária Itaú (uma por mês), lidas direto do Google com cópia de 5 minutos.
import { abasGuardado, lerFaixasGuardado } from "./google";
import { lerEntradasSemanas, lerOutrasSaidas, lerResumoConciliacao, type Conciliacao } from "./lerConciliacao";

/** Conciliações da Loja 2 (Mercado Esperança · Santo André). Mês novo: acrescentar aqui. */
const CONCILIACOES: Record<string, { mes: string; id: string }[]> = {
  "52.557.495/0001-58": [{ mes: "2026-11", id: "1qKtALWqSQOCzEFyUQjJ-oAlCgTw4xx3BzLXUUZ-bNlE" }],
};

let guardado: { vale: number; dados: Conciliacao[]; lidoEm: string; erro?: string; cnpj: string } | null = null;

export function esquecerConciliacao() {
  guardado = null;
}

/** Conciliações da loja (mês mais antigo primeiro), ou null se a loja não tem planilha de conciliação. */
export async function conciliacoesDaLoja(cnpj: string | null): Promise<{ lista: Conciliacao[]; lidoEm: string; erro?: string } | null> {
  const fontes = cnpj ? CONCILIACOES[cnpj] : undefined;
  if (!fontes?.length || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  if (guardado && guardado.cnpj === cnpj && guardado.vale > Date.now()) return { lista: guardado.dados, lidoEm: guardado.lidoEm, erro: guardado.erro };
  const dados: Conciliacao[] = [];
  let erro: string | undefined;
  // Lê todos os meses ao mesmo tempo (antes era um de cada vez).
  const ordem = [...fontes].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  // Resumo do mês + as abas das semanas (de onde saem as entradas separadas por tipo).
  const lidos = await Promise.allSettled(ordem.map(async (f) => {
    const abas = (await abasGuardado(f.id).catch(() => [] as string[])).filter((t) => /^semana/i.test(t));
    const faixas = ["'Resumo do mês'!A1:L120", ...abas.map((t) => `'${t.replace(/'/g, "''")}'!A1:F400`)];
    return lerFaixasGuardado(f.id, faixas);
  }));
  lidos.forEach((r, i) => {
    if (r.status === "fulfilled") dados.push({ ...lerResumoConciliacao(ordem[i].mes, r.value[0]), entradas: lerEntradasSemanas(r.value.slice(1)), respondidas: lerOutrasSaidas(r.value.slice(1)) });
    else erro = r.reason instanceof Error ? r.reason.message : "erro ao ler";
  });
  const lidoEm = new Date().toISOString();
  guardado = { vale: Date.now() + 5 * 60_000, dados, lidoEm, erro, cnpj: cnpj! };
  return { lista: dados, lidoEm, erro };
}
