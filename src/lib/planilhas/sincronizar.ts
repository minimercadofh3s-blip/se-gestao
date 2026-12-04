import "server-only";
// Puxa a planilha Fluxo de Caixa para o banco de dados do site.
// Regra: o dia só é regravado quando muda na planilha. Assim vale o que foi alterado por último:
// se você corrigir um dia no site, ele fica como está até alguém mudar esse dia na planilha.
import { supabaseServidor } from "../supabase/servidor";
import { abasDaPlanilha, FaltaChaveGoogle, lerFaixas } from "./google";
import { hashDia, lerAbaFluxo, mesDaAba, type DiaPlanilha } from "./lerFluxo";

export type ResultadoLeitura = { ok: boolean; mensagem: string; atualizados?: number; quando?: string };

const INTERVALO_MIN = 30; // leitura automática: no máximo a cada 30 minutos

export async function planilhaDoFluxo(lojaId: string) {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("planilhas_loja").select("planilha_id, ultima_leitura, ultimo_erro")
    .eq("loja_id", lojaId).eq("tipo", "fluxo").maybeSingle();
  return data as { planilha_id: string; ultima_leitura: string | null; ultimo_erro: string | null } | null;
}

/** Lê a planilha agora (botão "Atualizar da planilha"). */
export async function lerPlanilhaFluxo(lojaId: string): Promise<ResultadoLeitura> {
  const supabase = await supabaseServidor();
  const cfg = await planilhaDoFluxo(lojaId);
  if (!cfg) return { ok: false, mensagem: "Falta ligar a planilha: rode a etapa 5 (0005_planilhas.sql) no Supabase." };

  const registrar = (erro: string | null) =>
    supabase.from("planilhas_loja").update({ ultima_leitura: new Date().toISOString(), ultimo_erro: erro })
      .eq("loja_id", lojaId).eq("tipo", "fluxo");

  try {
    const abas = (await abasDaPlanilha(cfg.planilha_id)).map((t) => ({ t, mes: mesDaAba(t) })).filter((a) => a.mes);
    const conteudo = await lerFaixas(cfg.planilha_id, abas.map((a) => `'${a.t.replace(/'/g, "''")}'!A1:Z45`));
    const dias: DiaPlanilha[] = [];
    const avisos: string[] = [];
    abas.forEach((a, i) => {
      const r = lerAbaFluxo(a.mes!, conteudo[i]);
      dias.push(...r.dias);
      avisos.push(...r.avisos.map((x) => a.t + " " + x));
    });
    if (!dias.length) {
      await registrar("Nenhum dia encontrado nas abas Fluxo.");
      return { ok: false, mensagem: "Não achei nenhum dia lançado nas abas Fluxo da planilha." };
    }

    const datas = dias.map((d) => d.data).sort();
    const { data: existentes, error: e1 } = await supabase.from("fechamentos").select("data, hash_planilha")
      .eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas[datas.length - 1]);
    if (e1) throw new Error(/hash_planilha/.test(e1.message) ? "Falta rodar a etapa 5 (0005_planilhas.sql) no Supabase." : e1.message);
    const antes = new Map((existentes ?? []).map((f) => [f.data as string, f.hash_planilha as string | null]));

    const mudaram = dias.filter((d) => antes.get(d.data) !== hashDia(d));
    if (mudaram.length) {
      const { error } = await supabase.from("fechamentos").upsert(
        mudaram.map((d) => ({ loja_id: lojaId, data: d.data, ...d.valores, origem: "planilha", hash_planilha: hashDia(d) })),
        { onConflict: "loja_id,data" },
      );
      if (error) throw new Error(error.message);
    }
    const aviso = avisos.length ? ` Atenção: ${avisos.slice(0, 3).join("; ")}.` : "";
    await registrar(avisos.length ? avisos.join("; ").slice(0, 500) : null);
    return {
      ok: true, atualizados: mudaram.length, quando: new Date().toISOString(),
      mensagem: (mudaram.length ? `${mudaram.length} dia(s) atualizado(s) da planilha.` : "Tudo igual à planilha.") + aviso,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao ler a planilha.";
    if (!(e instanceof FaltaChaveGoogle)) await registrar(msg);
    return { ok: false, mensagem: msg };
  }
}

/** Leitura automática ao abrir a página: só se a última foi há mais de 30 minutos. Nunca trava a página. */
export async function lerPlanilhaSeAntiga(lojaId: string): Promise<void> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return;
  try {
    const cfg = await planilhaDoFluxo(lojaId);
    if (!cfg) return;
    if (cfg.ultima_leitura && Date.now() - new Date(cfg.ultima_leitura).getTime() < INTERVALO_MIN * 60_000) return;
    await Promise.race([lerPlanilhaFluxo(lojaId), new Promise((r) => setTimeout(r, 8000))]);
  } catch {
    // a página abre com o que já está no banco
  }
}
