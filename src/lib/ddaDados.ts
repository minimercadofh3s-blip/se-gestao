import "server-only";
// Boletos do DDA que estão no banco e não no site (Boletos › Conciliação com o DDA).
import { supabaseServidor } from "@/lib/supabase/servidor";
import { conciliarDda, type BoletoSite, type TituloGuardado } from "@/lib/dda";
import { hojeISO, somarDias } from "@/lib/datas";

export async function ddaForaDoSite(lojaId: string): Promise<{ itens: TituloGuardado[]; falta: boolean }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("dda_titulos")
    .select("codigo, beneficiario, cnpj, vencimento, valor, documento, tipo, proposta, situacao, comentario, comentado_em, primeiro_em, visto_em")
    .eq("loja_id", lojaId).neq("situacao", "lancado").order("vencimento").order("valor", { ascending: false }).limit(300);
  if (error) return { itens: [], falta: /dda_titulos|does not exist|schema cache/i.test(error.message) };
  type L = { codigo: string; beneficiario: string; cnpj: string | null; vencimento: string; valor: number; documento: string | null; tipo: string | null; proposta: boolean; situacao: string; comentario: string | null; comentado_em: string | null; primeiro_em: string; visto_em: string };
  // O site aprende: um beneficiário já lançado pelo DDA (o CNPJ fica na observação) vem com a mesma categoria e conta
  const aprendido = new Map<string, { categoria: string; conta: string }>();
  const { data: ant } = await supabase.from("boletos").select("observacao, categoria, conta").eq("loja_id", lojaId)
    .ilike("observacao", "%Lançado pelo DDA%").order("vencimento", { ascending: false }).limit(500);
  for (const b of (ant ?? []) as { observacao: string | null; categoria: string | null; conta: string | null }[]) {
    const cnpj = b.observacao?.match(/CNPJ ([\d./-]+)/)?.[1];
    if (cnpj && b.categoria && !aprendido.has(cnpj)) aprendido.set(cnpj, { categoria: b.categoria, conta: b.conta ?? "" });
  }
  // Baixa automática: o boleto do DDA que já foi lançado em Boletos (por qualquer caminho) sai da lista sozinho.
  let linhas = (data ?? []) as L[];
  if (linhas.length) {
    const datas = linhas.map((r) => r.vencimento).sort();
    const { data: bs } = await supabase.from("boletos").select("id, fornecedor, documento, valor, vencimento, pago, forma, dda_em").eq("loja_id", lojaId)
      .gte("vencimento", somarDias(datas[0], -40)).lte("vencimento", somarDias(datas[datas.length - 1], 40));
    type B = { id: string; fornecedor: string; documento: string | null; valor: number; vencimento: string; pago: boolean; forma: string; dda_em: string | null };
    const site: BoletoSite[] = ((bs ?? []) as B[]).map((b) => ({ id: b.id, fornecedor: b.fornecedor, documento: b.documento ?? "", valor: Number(b.valor), vencimento: b.vencimento, pago: b.pago, forma: b.forma, dda: !!b.dda_em }));
    const titulo = (r: L) => ({ beneficiario: r.beneficiario, cnpj: r.cnpj ?? "", vencimento: r.vencimento, documento: r.documento ?? "", valor: Number(r.valor), codigo: r.codigo, tipo: "", banco: "", proposta: r.proposta });
    const c = conciliarDda(linhas.map(titulo), site);
    const achados = new Set(c.conciliados.map((p) => p.t.codigo));
    if (achados.size) {
      linhas = linhas.filter((r) => !achados.has(r.codigo));
      await supabase.from("dda_titulos").update({ situacao: "lancado" }).eq("loja_id", lojaId).in("codigo", [...achados]);
      const marcar = c.conciliados.filter((p) => !p.b.dda).map((p) => p.b.id);
      if (marcar.length) await supabase.from("boletos").update({ dda_em: hojeISO() }).eq("loja_id", lojaId).in("id", marcar);
    }
  }
  return {
    falta: false,
    itens: linhas.map((r) => ({
      sugestao: r.cnpj ? aprendido.get(r.cnpj) : undefined,
      chave: r.codigo, codigo: r.codigo.length >= 40 ? r.codigo : "", beneficiario: r.beneficiario, cnpj: r.cnpj ?? "", vencimento: r.vencimento, valor: Number(r.valor),
      documento: r.documento ?? "", tipo: r.tipo ?? "", banco: "", proposta: r.proposta, situacao: r.situacao, comentario: r.comentario ?? "",
      comentadoEm: r.comentado_em ?? "", primeiroEm: r.primeiro_em, vistoEm: r.visto_em,
    })),
  };
}
