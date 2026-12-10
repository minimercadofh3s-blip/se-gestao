import "server-only";
// Notas fiscais emitidas contra a loja (tabela notas_fiscais), já conferidas com Boletos e com as abas SEMANA.
import { supabaseServidor } from "@/lib/supabase/servidor";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { conferir, mesmoFornecedor, type Achado, type NotaConferir } from "@/lib/conferirNotas";
import { somarDias } from "@/lib/datas";
import { lerNfe, type Parcela } from "@/lib/nfe";
import { lancarNota } from "@/lib/lancarNota";
import { espelharNotas } from "@/lib/planilhas/espelhar";

/** Notas já conferidas (remessa/bonificação no XML) neste servidor, para não baixar o XML de novo a cada tela. */
const jaConferidas = new Map<string, Set<string>>();

export type NotaTela = NotaConferir & { cnpj: string; serie: string; itens: number; formas: string[]; achado: Achado; criadoEm: string; cancelada: boolean; completa: boolean; conferidaEm: string | null; prazo?: number | null; vencSugerido?: string | null;
  /** Desconto do fornecedor no boleto: valor da nota menos o total dos boletos lançados dela (0 se não teve). */
  desconto: number;
  /** Os boletos em que a nota está lançada (para corrigir pela tela de Notas). */
  boletos: BoletoDaNota[] };
export type BoletoDaNota = { id: string; fornecedor: string; documento: string; valor: number; vencimento: string; forma: string; pago: boolean; observacao: string; categoria: string };

/** Notas desde `desde` (mais as pendentes antigas). Com `ate`, só as emitidas entre `desde` e `ate` (filtro por mês). */
export async function carregarNotas(lojaId: string, desde: string, ate?: string): Promise<{ notas: NotaTela[]; fornecedores: string[]; erro: string | null }> {
  const supabase = await supabaseServidor();
  const base = supabase.from("notas_fiscais").select("*").eq("loja_id", lojaId);
  const { data, error } = await (ate ? base.gte("emissao", desde).lte("emissao", ate) : base.or(`emissao.gte.${desde},situacao.eq.pendente`))
    .order("emissao", { ascending: false }).limit(ate ? 2000 : 500);
  if (error) return { notas: [], fornecedores: [], erro: /notas_fiscais|schema cache|not find/i.test(error.message) ? "Falta criar as notas fiscais no Supabase (etapa 11)." : error.message };
  const { data: nomes } = await supabase.from("fornecedores_cnpj").select("cnpj, nome").eq("loja_id", lojaId);
  const nomePor = new Map((nomes ?? []).map((x) => [String(x.cnpj), String(x.nome)]));
  // Mesmo nome para as filiais da empresa (mesma raiz de CNPJ, os 8 primeiros números)
  const porRaiz = new Map<string, string>();
  for (const [c, nome] of nomePor) if (c.length === 14 && !porRaiz.has(c.slice(0, 8))) porRaiz.set(c.slice(0, 8), nome);
  const nomeDe = (cnpj: string) => nomePor.get(cnpj) ?? (cnpj.length === 14 ? porRaiz.get(cnpj.slice(0, 8)) : undefined) ?? null;
  const emissoes = (data ?? []).map((r) => String(r.emissao ?? "")).filter(Boolean).sort();
  const inicio = somarDias(emissoes[0] ?? desde, -10);
  const [{ data: bol }, { semanas }] = await Promise.all([
    supabase.from("boletos").select("id, fornecedor, documento, observacao, valor, vencimento, forma, pago, categoria").eq("loja_id", lojaId).gte("vencimento", inicio),
    semanasDeCompras(lojaId).catch(() => ({ semanas: [] as Awaited<ReturnType<typeof semanasDeCompras>>["semanas"] })),
  ]);
  const linhasBol = (bol ?? []) as unknown as { id: string; fornecedor: string; documento: string | null; observacao: string | null; valor: number; vencimento: string; forma: string | null; pago: boolean; categoria?: string | null }[];
  const porId = new Map(linhasBol.map((b) => [String(b.id), { id: String(b.id), fornecedor: String(b.fornecedor), documento: String(b.documento ?? ""), valor: Number(b.valor), vencimento: String(b.vencimento), forma: String(b.forma ?? "Boleto"), pago: b.pago === true, observacao: String(b.observacao ?? ""), categoria: String(b.categoria ?? "") || "Mercadoria" }]));
  const boletos = linhasBol.map((b) => ({ id: String(b.id), fornecedor: String(b.fornecedor), documento: String(b.documento ?? ""), observacao: String(b.observacao ?? ""), valor: Number(b.valor), vencimento: String(b.vencimento) }));
  const compras = semanas.flatMap((s) => s.dias.flatMap((d) => d.compras.map((c) => ({ data: d.data, fornecedor: c.fornecedor, valor: c.valor }))));
  const aprendidos = new Map<string, string>(); // CNPJ → nome visto em Boletos/planilha
  const notas: NotaTela[] = (data ?? []).map((r) => {
    const n: NotaConferir = {
      chave: String(r.chave), numero: String(r.numero), emissao: String(r.emissao ?? ""), emitente: String(r.emitente), fantasia: String(r.fantasia ?? ""),
      nome: nomeDe(String(r.cnpj_emitente)), valor: Number(r.valor), parcelas: (r.parcelas ?? []) as Parcela[], situacao: r.situacao,
    };
    const achado = conferir(n, boletos, compras);
    // O site aprende o nome sozinho: a nota casou com um boleto/compra pelo número ou pelos valores → guarda o nome usado lá
    if (!n.nome && achado?.fornecedor && achado.como !== "valor") { n.nome = achado.fornecedor; aprendidos.set(String(r.cnpj_emitente), achado.fornecedor); }
    return { ...n, cnpj: String(r.cnpj_emitente), serie: String(r.serie ?? ""), itens: Number(r.itens), formas: (r.formas ?? []) as string[], achado, criadoEm: String(r.criado_em), cancelada: r.cancelada === true, completa: r.completa !== false, conferidaEm: r.conferida_em ? String(r.conferida_em) : null, desconto: 0, boletos: [] as BoletoDaNota[] };
  });
  // Notas do mesmo fornecedor ainda sem conferir já ganham o nome aprendido
  for (const x of notas) if (!x.nome && aprendidos.has(x.cnpj)) { x.nome = aprendidos.get(x.cnpj)!; if (!x.achado) x.achado = conferir(x, boletos, compras); }
  for (const x of notas) x.boletos = (x.achado?.ids ?? []).map((id) => porId.get(id)!).filter(Boolean).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  // Desconto no boleto: os boletos dessa nota (mesmo número e fornecedor) somam menos que a nota
  for (const x of notas) {
    const nome = (x.nome ?? (x.fantasia || x.emitente)).toUpperCase();
    const bs = boletos.filter((b) => b.documento === x.numero && (b.fornecedor.toUpperCase() === nome || mesmoFornecedor(x, b.fornecedor)));
    const d = Math.round((x.valor - bs.reduce((t, b) => t + b.valor, 0)) * 100) / 100;
    if (bs.length && d > 0.005) x.desconto = d;
  }
  if (aprendidos.size) {
    await supabase.from("fornecedores_cnpj").upsert([...aprendidos].filter(([c]) => /^\d{11,14}$/.test(c)).map(([cnpj, nome]) => ({ loja_id: lojaId, cnpj, nome })), { onConflict: "loja_id,cnpj", ignoreDuplicates: true });
  }
  // Notas antigas (lidas antes do site reconhecer remessa/bonificação): confere o XML uma vez das que estão pendentes
  const conferidas = jaConferidas.get(lojaId) ?? new Set<string>();
  jaConferidas.set(lojaId, conferidas);
  const arquivoDe = new Map((data ?? []).map((r) => [String(r.chave), r.arquivo ? String(r.arquivo) : null]));
  const rever = notas.filter((x) => x.completa && !x.cancelada && x.situacao === "pendente" && !x.achado && !conferidas.has(x.chave)
    && !x.formas.some((f) => f === "Remessa" || f === "Bonificação" || f === "Compra") && arquivoDe.get(x.chave)).slice(0, 40);
  await Promise.all(rever.map(async (x) => {
    conferidas.add(x.chave);
    const { data: arq } = await supabase.storage.from("notas").download(arquivoDe.get(x.chave)!);
    const lida = arq ? lerNfe(await arq.text()) : null;
    const marca = lida?.formas.find((f) => f === "Remessa" || f === "Bonificação");
    if (!marca) return;
    x.formas = [...x.formas, marca];
    await supabase.from("notas_fiscais").update({ formas: x.formas }).eq("loja_id", lojaId).eq("chave", x.chave);
  }));
  // Prazo de costume de cada fornecedor (dias da emissão até o 1º vencimento, nas notas que trazem as parcelas):
  // serve de sugestão quando a nota do fornecedor vem sem o vencimento no XML
  const prazos = new Map<string, number[]>();
  for (const x of notas) if (x.parcelas.length && x.emissao) {
    const d = Math.round((Date.parse(x.parcelas[0].vencimento) - Date.parse(x.emissao)) / 864e5);
    if (d > 0 && d < 120) prazos.set(x.cnpj.slice(0, 8), [...(prazos.get(x.cnpj.slice(0, 8)) ?? []), d]);
  }
  for (const x of notas) if (!x.parcelas.length && x.emissao) {
    const ds = (prazos.get(x.cnpj.slice(0, 8)) ?? []).sort((a, b) => a - b);
    if (ds.length) { x.prazo = ds[Math.floor(ds.length / 2)]; x.vencSugerido = somarDias(x.emissao, x.prazo); }
  }
  // Nota que já chegou, tem boleto e ainda não aparece em Boletos: lança sozinha (ex.: "Chegou" dado antes da nota completa)
  const lancadasAgora: string[] = [];
  for (const x of notas) {
    if (x.situacao === "chegou" && x.completa && x.parcelas.length && !x.cancelada && !x.achado) {
      const r = await lancarNota(supabase, lojaId, x.chave).catch(() => null);
      if (r && "parcelas" in r) { lancadasAgora.push(x.chave); x.achado = { como: "numero", texto: `Lançada em Boletos (${r.parcelas === 1 ? "1 parcela" : r.parcelas + " parcelas"}, ao confirmar a chegada)` }; }
    }
  }
  if (lancadasAgora.length) await espelharNotas(supabase, lojaId, lancadasAgora);
  const fornecedores = [...new Set([...boletos.map((b) => b.fornecedor.toUpperCase().replace(/\s*\(.*$/, "").trim()), ...nomePor.values()])].filter(Boolean).sort();
  return { notas, fornecedores, erro: null };
}

/** Quantos dias desde a emissão. */
export const diasDesde = (emissao: string, hoje: string) => Math.max(0, Math.round((Date.parse(hoje) - Date.parse(emissao)) / 864e5));

/** Meses que têm notas (aaaa-mm), do mais novo para o mais antigo, com quantas notas e o valor. */
export async function mesesComNotas(lojaId: string): Promise<{ mes: string; qtd: number; valor: number }[]> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("notas_fiscais").select("emissao, valor, cancelada").eq("loja_id", lojaId).not("emissao", "is", null).limit(20000);
  const por = new Map<string, { qtd: number; valor: number }>();
  for (const r of data ?? []) {
    const m = String(r.emissao).slice(0, 7);
    const x = por.get(m) ?? { qtd: 0, valor: 0 };
    x.qtd++; if (!r.cancelada) x.valor += Number(r.valor);
    por.set(m, x);
  }
  return [...por].map(([mes, x]) => ({ mes, ...x })).sort((a, b) => b.mes.localeCompare(a.mes));
}

export { precisaAtencao } from "@/lib/conferirNotas";
