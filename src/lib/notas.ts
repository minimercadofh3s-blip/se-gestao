import "server-only";
// Notas fiscais emitidas contra a loja (tabela notas_fiscais), já conferidas com Boletos e com as abas SEMANA.
import { supabaseServidor } from "@/lib/supabase/servidor";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { conferir, type Achado, type NotaConferir } from "@/lib/conferirNotas";
import { somarDias } from "@/lib/datas";
import type { Parcela } from "@/lib/nfe";

export type NotaTela = NotaConferir & { cnpj: string; serie: string; itens: number; formas: string[]; achado: Achado; criadoEm: string; cancelada: boolean; completa: boolean };

export async function carregarNotas(lojaId: string, desde: string): Promise<{ notas: NotaTela[]; fornecedores: string[]; erro: string | null }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("notas_fiscais").select("*").eq("loja_id", lojaId)
    .or(`emissao.gte.${desde},situacao.eq.pendente`).order("emissao", { ascending: false }).limit(500);
  if (error) return { notas: [], fornecedores: [], erro: /notas_fiscais|schema cache|not find/i.test(error.message) ? "Falta criar as notas fiscais no Supabase (etapa 11)." : error.message };
  const { data: nomes } = await supabase.from("fornecedores_cnpj").select("cnpj, nome").eq("loja_id", lojaId);
  const nomePor = new Map((nomes ?? []).map((x) => [String(x.cnpj), String(x.nome)]));
  const emissoes = (data ?? []).map((r) => String(r.emissao ?? "")).filter(Boolean).sort();
  const inicio = somarDias(emissoes[0] ?? desde, -10);
  const [{ data: bol }, { semanas }] = await Promise.all([
    supabase.from("boletos").select("fornecedor, documento, observacao, valor, vencimento").eq("loja_id", lojaId).gte("vencimento", inicio),
    semanasDeCompras(lojaId).catch(() => ({ semanas: [] as Awaited<ReturnType<typeof semanasDeCompras>>["semanas"] })),
  ]);
  const boletos = (bol ?? []).map((b) => ({ fornecedor: String(b.fornecedor), documento: String(b.documento ?? ""), observacao: String(b.observacao ?? ""), valor: Number(b.valor), vencimento: String(b.vencimento) }));
  const compras = semanas.flatMap((s) => s.dias.flatMap((d) => d.compras.map((c) => ({ data: d.data, fornecedor: c.fornecedor, valor: c.valor }))));
  const notas: NotaTela[] = (data ?? []).map((r) => {
    const n: NotaConferir = {
      chave: String(r.chave), numero: String(r.numero), emissao: String(r.emissao ?? ""), emitente: String(r.emitente), fantasia: String(r.fantasia ?? ""),
      nome: nomePor.get(String(r.cnpj_emitente)) ?? null, valor: Number(r.valor), parcelas: (r.parcelas ?? []) as Parcela[], situacao: r.situacao,
    };
    return { ...n, cnpj: String(r.cnpj_emitente), serie: String(r.serie ?? ""), itens: Number(r.itens), formas: (r.formas ?? []) as string[], achado: conferir(n, boletos, compras), criadoEm: String(r.criado_em), cancelada: r.cancelada === true, completa: r.completa !== false };
  });
  const fornecedores = [...new Set([...boletos.map((b) => b.fornecedor.toUpperCase().replace(/\s*\(.*$/, "").trim()), ...nomePor.values()])].filter(Boolean).sort();
  return { notas, fornecedores, erro: null };
}

/** Quantos dias desde a emissão. */
export const diasDesde = (emissao: string, hoje: string) => Math.max(0, Math.round((Date.parse(hoje) - Date.parse(emissao)) / 864e5));
