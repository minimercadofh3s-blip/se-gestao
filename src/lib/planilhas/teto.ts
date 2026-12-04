import "server-only";
// Planilha Teto de Gasto (roteiro de compras por semana). Lida direto do Google, com cópia de 5 minutos.
import { abasDaPlanilha, lerFaixas } from "./google";
import { lerAbaRoteiro, mesDoRoteiro, type Roteiro } from "./lerRoteiro";

/** Planilha Teto de Gasto da Loja 2 (Mercado Esperança · Santo André). */
const PLANILHA_TETO: Record<string, string> = { "52.557.495/0001-58": "1WMOR9mkOPWKm7UEjSRt1kAMpf0I773wpSjCbPOwqve8" };

let guardado: { chave: string; vale: number; dados: Roteiro[]; lidoEm: string } | null = null;

export function esquecerRoteiro() {
  guardado = null;
}

/** Roteiros de compras (um por mês) da loja, ou null se a loja não tem a planilha / não deu para ler. */
export async function roteirosDaLoja(cnpj: string | null, hoje: string): Promise<{ roteiros: Roteiro[]; lidoEm: string; erro?: string } | null> {
  const id = cnpj ? PLANILHA_TETO[cnpj] : undefined;
  if (!id || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  if (guardado && guardado.chave === id && guardado.vale > Date.now()) return { roteiros: guardado.dados, lidoEm: guardado.lidoEm };
  try {
    const abas = (await abasDaPlanilha(id)).map((t) => ({ t, mes: mesDoRoteiro(t, hoje) })).filter((a) => a.mes);
    const conteudo = await lerFaixas(id, abas.map((a) => `'${a.t.replace(/'/g, "''")}'!A1:K200`));
    const dados = abas.map((a, i) => lerAbaRoteiro(a.mes!, conteudo[i])).sort((a, b) => (a.mes < b.mes ? -1 : 1));
    const lidoEm = new Date().toISOString();
    guardado = { chave: id, vale: Date.now() + 5 * 60_000, dados, lidoEm };
    return { roteiros: dados, lidoEm };
  } catch (e) {
    return { roteiros: [], lidoEm: new Date().toISOString(), erro: e instanceof Error ? e.message : "erro ao ler" };
  }
}

/** Semana do roteiro que contém hoje (segunda a domingo); se não houver, a próxima; senão a última. */
export function semanaDeHoje(roteiros: Roteiro[], hoje: string): { mes: string; n: number } | null {
  const todas = roteiros.flatMap((r) => r.semanas.map((s) => ({ mes: r.mes, s })));
  if (!todas.length) return null;
  const domingo = (fim: string) => new Date(Date.parse(fim + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
  const achou = todas.find(({ s }) => s.inicio && s.fim && s.inicio <= hoje && hoje <= domingo(s.fim))
    ?? todas.find(({ s }) => s.inicio && s.inicio > hoje)
    ?? todas[todas.length - 1];
  return { mes: achou.mes, n: achou.s.n };
}
