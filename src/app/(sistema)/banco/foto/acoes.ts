"use server";
// Fechamento por foto: lê os relatórios com o Claude e grava o fechamento (no site e na planilha Fluxo).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { FaltaChaveAnthropic, lerFechamento, type Arquivo, type LeituraFechamento } from "@/lib/lerFechamento";
import { planilhaDoFluxo } from "@/lib/planilhas/sincronizar";
import { espelharFechamento, type CampoNota } from "@/lib/planilhas/espelharFluxo";

const TIPOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const LIMITE = 4 * 1024 * 1024;

export type Lido = { ok: boolean; erro?: string; leitura?: LeituraFechamento };

export async function lerArquivos(form: FormData): Promise<Lido> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const arquivos = form.getAll("arquivo").filter((a): a is File => a instanceof File && a.size > 0);
  if (!arquivos.length) return { ok: false, erro: "Escolha pelo menos uma foto ou arquivo." };
  if (arquivos.length > 10) return { ok: false, erro: "Mande no máximo 10 arquivos de uma vez." };
  const ruim = arquivos.find((a) => !TIPOS.includes(a.type));
  if (ruim) return { ok: false, erro: `O arquivo "${ruim.name}" não é foto (JPG, PNG) nem PDF.` };
  if (arquivos.reduce((s, a) => s + a.size, 0) > LIMITE) return { ok: false, erro: "Os arquivos passam de 4 MB juntos. Mande menos de cada vez ou PDFs menores." };

  const lista: Arquivo[] = await Promise.all(arquivos.map(async (a) => ({ tipo: a.type, base64: Buffer.from(await a.arrayBuffer()).toString("base64") })));
  const dica = String(form.get("data") ?? "") || hojeISO();
  try {
    return { ok: true, leitura: await lerFechamento(lista, dica) };
  } catch (e) {
    if (e instanceof FaltaChaveAnthropic) return { ok: false, erro: e.message };
    console.error("leitura do fechamento", e);
    return { ok: false, erro: "Não consegui ler agora. Tente de novo em instantes. (" + (e instanceof Error ? e.message.slice(0, 160) : "erro") + ")" };
  }
}

export type Existente = { compras: number; custoFixo: number; contaVariavel: number; temVenda: boolean } | null;

/** O que já está lançado no dia (para não apagar compras e custo fixo). */
export async function fechamentoDoDia(data: string): Promise<Existente> {
  const sessao = await lojaAtual();
  if (!sessao?.loja || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const supabase = await supabaseServidor();
  const { data: f } = await supabase.from("fechamentos").select("compras, custo_fixo, conta_variavel, venda_sistema")
    .eq("loja_id", sessao.loja.id).eq("data", data).maybeSingle();
  return f ? { compras: Number(f.compras), custoFixo: Number(f.custo_fixo), contaVariavel: Number(f.conta_variavel), temVenda: Number(f.venda_sistema) > 0 } : null;
}

export type Pedido = {
  data: string;
  valores: Record<"dinheiro" | "debito" | "credito" | "alimentacao" | "convenio" | "pix" | "venda_sistema" | "sangria" | "conta_variavel", number>;
  notas: Partial<Record<CampoNota, string>>;
};
export type Salvo = { ok: boolean; erro?: string; aviso?: string };

const ROTULO: Record<CampoNota, string> = {
  venda_sistema: "Venda do sistema", dinheiro: "Dinheiro", debito: "Débito", credito: "Crédito", alimentacao: "Alimentação",
  convenio: "Convênio", pix: "Pix", sangria: "Sangria", conta_variavel: "Conta variável", diferenca: "Diferença",
};

export async function salvarPorFoto(p: Pedido): Promise<Salvo> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return { ok: false, erro: "Informe a data do fechamento." };
  if (p.data > hojeISO()) return { ok: false, erro: "Não dá para lançar fechamento de um dia que ainda não chegou." };
  for (const v of Object.values(p.valores)) if (!Number.isFinite(v) || v < 0) return { ok: false, erro: "Confira os valores: nenhum pode ser negativo." };
  if (!p.valores.venda_sistema) return { ok: false, erro: "Falta a venda do sistema." };

  const lojaId = sessao.loja.id;
  const supabase = await supabaseServidor();
  const { data: antes } = await supabase.from("fechamentos").select("compras, custo_fixo").eq("loja_id", lojaId).eq("data", p.data).maybeSingle();
  const observacao = (Object.keys(ROTULO) as CampoNota[]).filter((k) => p.notas[k]?.trim()).map((k) => `【${ROTULO[k]}】 ${p.notas[k]!.trim()}`).join("\n\n");
  const linha = {
    loja_id: lojaId, data: p.data, ...p.valores, compras: Number(antes?.compras ?? 0), custo_fixo: Number(antes?.custo_fixo ?? 0),
    observacao: observacao.slice(0, 8000) || null, origem: "site",
  };
  const { error } = await supabase.from("fechamentos").upsert(linha, { onConflict: "loja_id,data" });
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };

  // Espelho na planilha Fluxo de Caixa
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
  revalidatePath("/", "layout");
  return { ok: true, aviso };
}
