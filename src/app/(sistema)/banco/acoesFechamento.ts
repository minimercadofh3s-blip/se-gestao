"use server";
// Fechamento Caixa: grava o fechamento do dia digitado na tela guiada (no site e na planilha Fluxo, com os comentários).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerObservacao, montarObservacao } from "@/lib/fluxo";
import { MERCADORIA } from "@/lib/categorias";
import { acrescentarBoletoNaPlanilha, acrescentarCompraNaSemana, marcarPagoNaPlanilha } from "@/lib/planilhas/espelhar";
import { planilhaDoFluxo } from "@/lib/planilhas/sincronizar";
import { espelharFechamento, limparFechamentoNaPlanilha, type CampoNota } from "@/lib/planilhas/espelharFluxo";

export type Existente = { temVenda: boolean } | null;

/** Se o dia já tem fechamento com venda lançada (para avisar antes de substituir). */
export async function fechamentoDoDia(data: string): Promise<Existente> {
  const sessao = await lojaAtual();
  if (!sessao?.loja || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const supabase = await supabaseServidor();
  const { data: f } = await supabase.from("fechamentos").select("venda_sistema").eq("loja_id", sessao.loja.id).eq("data", data).maybeSingle();
  return f ? { temVenda: Number(f.venda_sistema) > 0 } : null;
}

export type Pedido = {
  data: string;
  valores: Record<"dinheiro" | "debito" | "credito" | "alimentacao" | "convenio" | "pix" | "venda_sistema" | "sangria" | "conta_variavel", number>;
  notas: Partial<Record<CampoNota, string>>;
  /** Sangrias marcadas como "Compra de mercadoria": viram compra paga (forma Sangria) em Boletos e na planilha de Compras. */
  compras?: { valor: number; descricao: string }[];
};
export type Salvo = { ok: boolean; erro?: string; aviso?: string };


export async function salvarFechamentoCaixa(p: Pedido): Promise<Salvo> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return { ok: false, erro: "Informe a data do fechamento." };
  if (p.data > hojeISO()) return { ok: false, erro: "Não dá para lançar fechamento de um dia que ainda não chegou." };
  for (const v of Object.values(p.valores)) if (!Number.isFinite(v) || v < 0) return { ok: false, erro: "Confira os valores: nenhum pode ser negativo." };
  if (!p.valores.venda_sistema) return { ok: false, erro: "Falta a venda do sistema (total da sessão)." };

  const lojaId = sessao.loja.id;
  const supabase = await supabaseServidor();
  const { data: antes } = await supabase.from("fechamentos").select("compras, custo_fixo").eq("loja_id", lojaId).eq("data", p.data).maybeSingle();
  const observacao = montarObservacao(p.notas);
  const linha = {
    loja_id: lojaId, data: p.data, ...p.valores, compras: Number(antes?.compras ?? 0), custo_fixo: Number(antes?.custo_fixo ?? 0),
    observacao: observacao.slice(0, 8000) || null, origem: "site",
  };
  const { error } = await supabase.from("fechamentos").upsert(linha, { onConflict: "loja_id,data" });
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };

  // Espelho na planilha Fluxo de Caixa (valores + comentário em cada célula)
  let aviso = "";
  const fluxo = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? await planilhaDoFluxo(lojaId).catch(() => null) : null;
  if (fluxo) {
    try {
      const r = await espelharFechamento(fluxo.planilha_id, p.data, p.valores, p.notas);
      aviso = r.msg;
      if (r.planilha)
        await supabase.from("fechamentos").update({ ...r.planilha.valores, hash_planilha: r.planilha.hash }).eq("loja_id", lojaId).eq("data", p.data);
    } catch (e) {
      aviso = "salvo no site, mas a planilha não foi atualizada: " + (e instanceof Error ? e.message : "erro");
    }
  }
  // Compras pagas com sangria: entram em Boletos (já pagas, forma Sangria) e na BASE DE NOTAS. Salvar de novo não duplica.
  const lancadas: string[] = [];
  for (const c of (p.compras ?? []).filter((x) => Number.isFinite(x.valor) && x.valor > 0).slice(0, 30)) {
    const valor = Math.round(c.valor * 100) / 100;
    const fornecedor = (c.descricao.trim() || "COMPRA (SANGRIA)").toUpperCase().slice(0, 120);
    const { data: ja } = await supabase.from("boletos").select("id").eq("loja_id", lojaId).eq("vencimento", p.data).eq("forma", "Sangria").eq("valor", valor).ilike("fornecedor", fornecedor).limit(1);
    if (ja?.length) continue;
    const observacao = `Pago com sangria do fechamento de ${p.data.slice(8, 10)}/${p.data.slice(5, 7)}`;
    const { error: e } = await supabase.from("boletos").insert({ loja_id: lojaId, fornecedor, documento: null, vencimento: p.data, valor, forma: "Sangria", pago: true, pago_em: p.data, categoria: MERCADORIA, observacao });
    if (e) { aviso = [aviso, `a compra ${fornecedor} não foi para Boletos: ${e.message}`].filter(Boolean).join("; "); continue; }
    lancadas.push(fornecedor);
    const a = await acrescentarBoletoNaPlanilha(lojaId, { fornecedor, documento: null, valor, vencimento: p.data, forma: "Sangria", observacao, hoje: hojeISO() });
    const b = a ? a : await marcarPagoNaPlanilha(lojaId, { fornecedor, documento: null, valor, vencimento: p.data }, true);
    if (b) aviso = [aviso, `${fornecedor}: ${b}`].filter(Boolean).join("; ");
    const w = await acrescentarCompraNaSemana(lojaId, { data: p.data, fornecedor, forma: "Sangria", valor });
    if (w) aviso = [aviso, `${fornecedor}: ${w}`].filter(Boolean).join("; ");
  }
  if (lancadas.length) aviso = [aviso, `compra${lancadas.length > 1 ? "s" : ""} ${lancadas.join(", ")} lançada${lancadas.length > 1 ? "s" : ""} em Boletos e na planilha de Compras`].filter(Boolean).join("; ");
  revalidatePath("/", "layout");
  return { ok: true, aviso };
}

const VENDA = ["dinheiro", "debito", "credito", "alimentacao", "convenio", "pix", "venda_sistema", "sangria", "conta_variavel"] as const;
const ddmmTxt = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** Fechamento lançado no dia errado (ex.: o de ontem gravado com a data de hoje): passa as vendas, a sangria e os
 *  comentários para o dia certo, no site e na planilha Fluxo. Compras e custo fixo ficam em cada dia, como estão. */
export async function moverFechamento(de: string, para: string): Promise<Salvo> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(de) || !iso.test(para) || de === para) return { ok: false, erro: "Escolha o dia certo do fechamento." };
  if (para > hojeISO()) return { ok: false, erro: "Não dá para passar o fechamento para um dia que ainda não chegou." };
  const lojaId = sessao.loja.id;
  const supabase = await supabaseServidor();
  const { data: rows, error: e0 } = await supabase.from("fechamentos").select("*").eq("loja_id", lojaId).in("data", [de, para]);
  if (e0) return { ok: false, erro: "Não foi possível ler os fechamentos: " + e0.message };
  const origem = rows?.find((r) => String(r.data) === de), destino = rows?.find((r) => String(r.data) === para);
  if (!origem || !Number(origem.venda_sistema)) return { ok: false, erro: `O dia ${ddmmTxt(de)} não tem fechamento para mudar.` };
  if (destino && Number(destino.venda_sistema) > 0) return { ok: false, erro: `O dia ${ddmmTxt(para)} já tem fechamento lançado. Corrija os dois dias pelo formulário.` };
  const valores = Object.fromEntries(VENDA.map((k) => [k, Number(origem[k] ?? 0)])) as Pedido["valores"];
  const observacao = origem.observacao ? String(origem.observacao) : null;
  const { error: e1 } = await supabase.from("fechamentos").upsert({
    loja_id: lojaId, data: para, ...valores, compras: Number(destino?.compras ?? 0), custo_fixo: Number(destino?.custo_fixo ?? 0), observacao, origem: "site",
  }, { onConflict: "loja_id,data" });
  if (e1) return { ok: false, erro: "Não foi possível salvar: " + e1.message };
  // O dia errado: sem compras nem custo fixo, sai; com eles, fica só com eles.
  const { error: e2 } = Number(origem.compras) || Number(origem.custo_fixo)
    ? await supabase.from("fechamentos").update({ ...Object.fromEntries(VENDA.map((k) => [k, 0])), observacao: null, hash_planilha: null }).eq("loja_id", lojaId).eq("data", de)
    : await supabase.from("fechamentos").delete().eq("loja_id", lojaId).eq("data", de);
  if (e2) return { ok: false, erro: `O fechamento foi copiado para ${ddmmTxt(para)}, mas não consegui tirar de ${ddmmTxt(de)}: ${e2.message}` };

  let aviso = "";
  const fluxo = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? await planilhaDoFluxo(lojaId).catch(() => null) : null;
  if (fluxo) {
    try {
      const r = await espelharFechamento(fluxo.planilha_id, para, valores, lerObservacao(observacao ?? "").notas);
      if (r.planilha) await supabase.from("fechamentos").update({ ...r.planilha.valores, hash_planilha: r.planilha.hash }).eq("loja_id", lojaId).eq("data", para);
      const l = await limparFechamentoNaPlanilha(fluxo.planilha_id, de);
      aviso = r.ok && l.ok ? `planilha atualizada: ${ddmmTxt(para)} preenchido e ${ddmmTxt(de)} limpo` : [r.msg, l.msg].filter(Boolean).join("; ");
    } catch (e) {
      aviso = "mudado no site, mas a planilha não foi atualizada: " + (e instanceof Error ? e.message : "erro");
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, aviso };
}
