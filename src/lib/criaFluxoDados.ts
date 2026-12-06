import "server-only";
// Cria Fluxo: leitura dos parâmetros da loja no Supabase (tabela da etapa 16).
// Sem a tabela, devolve os parâmetros padrão e `falta: true` para a tela explicar como criar.
import { supabaseServidor } from "./supabase/servidor";
import { CONFIG_PADRAO, type ConfigFluxo } from "./criaFluxo";

const semTabela = (msg: string) => /cria_fluxo_config|does not exist|schema cache/i.test(msg);

export async function configDaLoja(lojaId: string): Promise<{ cfg: ConfigFluxo; salvo: boolean; falta: boolean; erro?: string }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("cria_fluxo_config")
    .select("abertura, saldo_banco, caixa_fisico, pct_meta, prolabore_semana, reserva_min, reserva_seg")
    .eq("loja_id", lojaId)
    .maybeSingle();
  if (error) return { cfg: CONFIG_PADRAO, salvo: false, falta: semTabela(error.message), erro: error.message };
  if (!data) return { cfg: CONFIG_PADRAO, salvo: false, falta: false };
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    salvo: true, falta: false,
    cfg: {
      abertura: data.abertura ?? null, saldoBanco: n(data.saldo_banco), caixaFisico: n(data.caixa_fisico),
      pctMeta: Number(data.pct_meta), prolaboreSemana: Number(data.prolabore_semana),
      reservaMin: Number(data.reserva_min), reservaSeg: Number(data.reserva_seg),
    },
  };
}
