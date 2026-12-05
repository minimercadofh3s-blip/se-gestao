import "server-only";
// Abas SEMANA das planilhas de Compras (uma planilha por mês), lidas direto do Google, com cópia de 5 minutos.
import { abasDaPlanilha, lerFaixas } from "./google";
import { planilhasDaLoja } from "./sincronizar";
import { lerAbaSemana, type SemanaCompras } from "./lerSemana";

const guardado = new Map<string, { vale: number; semanas: SemanaCompras[]; lidoEm: string }>();
export function esquecerSemanas() { guardado.clear(); }

/** Semanas dos últimos `meses` meses de planilhas de Compras ligadas à loja, da mais antiga para a mais nova. */
export async function semanasDeCompras(lojaId: string, meses = 4): Promise<{ semanas: SemanaCompras[]; lidoEm: string; erro?: string }> {
  const g = guardado.get(lojaId);
  if (g && g.vale > Date.now()) return g;
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return { semanas: [], lidoEm: new Date().toISOString(), erro: "Falta a chave do Google no servidor." };
  try {
    const pls = (await planilhasDaLoja(lojaId)).filter((p) => p.tipo.startsWith("compras-")).sort((a, b) => (a.tipo < b.tipo ? -1 : 1)).slice(-meses);
    if (!pls.length) return { semanas: [], lidoEm: new Date().toISOString(), erro: "Nenhuma planilha de Compras ligada. Ligue a planilha do mês em Boletos." };
    const porSegunda = new Map<string, SemanaCompras>();
    await Promise.all(pls.map(async (p) => {
      const mes = p.tipo.slice("compras-".length);
      const abas = (await abasDaPlanilha(p.planilha_id)).filter((t) => /^SEMANA\s*\d+$/i.test(t.trim()));
      const conteudo = await lerFaixas(p.planilha_id, abas.map((t) => `'${t.replace(/'/g, "''")}'!A1:Y60`), true);
      abas.forEach((t, i) => {
        const s = lerAbaSemana(t, mes, conteudo[i]);
        if (!s) return;
        const antes = porSegunda.get(s.segunda);
        const n = (x: SemanaCompras) => x.dias.reduce((k, d) => k + d.compras.length, 0) + x.vence.reduce((k, d) => k + d.itens.length, 0);
        if (!antes || n(s) > n(antes)) porSegunda.set(s.segunda, s); // a mesma semana em dois meses: fica a mais preenchida
      });
    }));
    const semanas = [...porSegunda.values()].sort((a, b) => (a.segunda < b.segunda ? -1 : 1));
    const r = { vale: Date.now() + 5 * 60_000, semanas, lidoEm: new Date().toISOString() };
    guardado.set(lojaId, r);
    return r;
  } catch (e) {
    return { semanas: [], lidoEm: new Date().toISOString(), erro: e instanceof Error ? e.message : "erro ao ler a planilha" };
  }
}
