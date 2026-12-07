import "server-only";
// Boletos do DDA que estão no banco e não no site (Boletos › Conciliação com o DDA).
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { TituloGuardado } from "@/lib/dda";

export async function ddaForaDoSite(lojaId: string): Promise<{ itens: TituloGuardado[]; falta: boolean }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("dda_titulos")
    .select("codigo, beneficiario, cnpj, vencimento, valor, documento, tipo, proposta, situacao, comentario, comentado_em, primeiro_em, visto_em")
    .eq("loja_id", lojaId).neq("situacao", "lancado").order("vencimento").order("valor", { ascending: false }).limit(300);
  if (error) return { itens: [], falta: /dda_titulos|does not exist|schema cache/i.test(error.message) };
  type L = { codigo: string; beneficiario: string; cnpj: string | null; vencimento: string; valor: number; documento: string | null; tipo: string | null; proposta: boolean; situacao: string; comentario: string | null; comentado_em: string | null; primeiro_em: string; visto_em: string };
  return {
    falta: false,
    itens: ((data ?? []) as L[]).map((r) => ({
      chave: r.codigo, codigo: r.codigo.length >= 40 ? r.codigo : "", beneficiario: r.beneficiario, cnpj: r.cnpj ?? "", vencimento: r.vencimento, valor: Number(r.valor),
      documento: r.documento ?? "", tipo: r.tipo ?? "", banco: "", proposta: r.proposta, situacao: r.situacao, comentario: r.comentario ?? "",
      comentadoEm: r.comentado_em ?? "", primeiroEm: r.primeiro_em, vistoEm: r.visto_em,
    })),
  };
}
