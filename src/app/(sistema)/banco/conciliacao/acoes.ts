"use server";
// Banco › Conciliação: anexar o extrato OFX do Itaú e responder o que cada saída é.
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { ENTRADAS, GRUPOS_COMPRA, SAIDAS, casa, nomeDaRegra, nomeDo } from "@/lib/extrato/classificar";
import { lancarComprasDoBanco, lancarComprasDoNome } from "@/lib/extrato/lancarCompras";
import { marcarPagoVarios } from "@/app/(sistema)/boletos/acoes";
import type { AcaoCheck } from "@/lib/extrato/relatorioSemana";
import { lerOfx } from "@/lib/extrato/ofx";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { extratoOpenFinance, openFinanceLigado, soOsNovos } from "@/lib/extrato/openFinance";
import { hojeISO, somarDias } from "@/lib/datas";

export type ResultadoExtrato = { ok: boolean; erro?: string; msg?: string };

function textoCompras(r: { lancadas: number; confirmadas: number; avisos: string[] }): string | undefined {
  const partes = [
    r.lancadas ? `${r.lancadas} ${r.lancadas > 1 ? "compras lançadas" : "compra lançada"} em Compras` : "",
    r.confirmadas ? `${r.confirmadas} já ${r.confirmadas > 1 ? "estavam" : "estava"} em Compras (✓ confirmado no banco)` : "",
  ].filter(Boolean);
  if (!partes.length && !r.avisos.length) return undefined;
  return partes.join(" · ") + (r.avisos.length ? (partes.length ? " · " : "") + "Atenção: " + r.avisos.join("; ") : "");
}
const GESTOR = ["dono", "gerente"];
const FALTA = "Falta criar as tabelas do extrato no banco de dados: no Supabase, abra SQL Editor, cole o arquivo supabase/migrations/0017_extrato.sql e clique em Run.";

export async function anexarExtrato(_antes: ResultadoExtrato | null, form: FormData): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente anexam o extrato." };
  const arq = form.get("arquivo");
  if (!(arq instanceof File) || !arq.size) return { ok: false, erro: "Escolha o arquivo do extrato (.ofx)." };
  if (arq.size > 4 * 1024 * 1024) return { ok: false, erro: "Arquivo grande demais (até 4 MB). Exporte um período menor." };
  const texto = await arq.text();
  if (texto.startsWith("%PDF")) return { ok: false, erro: "Este arquivo é o PDF do extrato. No Itaú, escolha exportar em OFX (às vezes aparece como \"Money\" ou \"arquivo para sistemas\")." };
  if (/^PK/.test(texto) || /\.(xlsx?|csv|txt)$/i.test(arq.name)) return { ok: false, erro: "Este arquivo é planilha ou texto. No Itaú, escolha exportar em OFX." };
  let e;
  try {
    e = lerOfx(texto);
  } catch {
    return { ok: false, erro: "Não consegui ler este arquivo. No Itaú, exporte o extrato no formato OFX." };
  }
  if (!e.lancamentos.length) return { ok: false, erro: "O arquivo não tem lançamentos." };

  const supabase = await supabaseServidor();
  const lojaId = sessao.loja.id;
  // Quantos já existiam (o mesmo lançamento em dois arquivos não entra duas vezes).
  const datas = e.lancamentos.flatMap((l) => [l.data, l.dataBanco]).sort();
  const { count: antes } = await supabase.from("extrato_lancamentos").select("chave", { count: "exact", head: true }).eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas.at(-1)!);
  // O que veio antes pelo Open Finance no mesmo dia e valor sai: o OFX tem o texto que as regras conhecem.
  const { data: doBanco } = await supabase.from("extrato_lancamentos").select("chave, data, valor").eq("loja_id", lojaId).like("chave", "of|%").gte("data", datas[0]).lte("data", datas.at(-1)!);
  if (doBanco?.length) {
    const sobram = new Set(soOsNovos(doBanco as { chave: string; data: string; valor: number }[], e.lancamentos).map((x) => x.chave));
    const tirar = (doBanco as { chave: string }[]).map((x) => x.chave).filter((c) => !sobram.has(c));
    for (let i = 0; i < tirar.length; i += 200) await supabase.from("extrato_lancamentos").delete().eq("loja_id", lojaId).in("chave", tirar.slice(i, i + 200));
  }
  for (let i = 0; i < e.lancamentos.length; i += 500) {
    const lote = e.lancamentos.slice(i, i + 500).map((l) => ({ loja_id: lojaId, chave: l.chave, data: l.data, valor: l.valor, descricao: l.descricao, por: sessao.email }));
    const { error } = await supabase.from("extrato_lancamentos").upsert(lote, { onConflict: "loja_id,chave", ignoreDuplicates: true });
    if (error) return { ok: false, erro: /extrato_lancamentos/.test(error.message) ? FALTA : "Não foi possível salvar: " + error.message };
  }
  // Fim de semana lançado na segunda: o que já estava no site com o dia do banco passa para o dia em que aconteceu.
  const mudar = new Map<string, string[]>();
  for (const l of e.lancamentos) if (l.data !== l.dataBanco) mudar.set(l.data, [...(mudar.get(l.data) ?? []), l.chave]);
  for (const [data, chaves] of mudar)
    for (let i = 0; i < chaves.length; i += 200) await supabase.from("extrato_lancamentos").update({ data }).eq("loja_id", lojaId).in("chave", chaves.slice(i, i + 200));
  const { count: depois } = await supabase.from("extrato_lancamentos").select("chave", { count: "exact", head: true }).eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas.at(-1)!);
  // Saldo de cada dia do extrato (e o saldo atual da conta) viram o saldo do banco no site.
  const saldos = [...e.saldos];
  if (e.saldoAtual && (!e.ate || e.saldoAtual.data >= e.ate)) saldos.push(e.saldoAtual);
  if (saldos.length) await supabase.from("saldos_banco").upsert(saldos.map((s) => ({ loja_id: lojaId, data: s.data, saldo: s.saldo })), { onConflict: "loja_id,data" });
  // Nomes já respondidos como compra (ex.: Ceasa): os Pix novos deles vão para Compras no dia em que aconteceram.
  let compras: string | undefined;
  const { data: rg } = await supabase.from("extrato_regras").select("nome, grupo").eq("loja_id", lojaId).in("grupo", [...GRUPOS_COMPRA]);
  if (rg?.length) {
    const tot = { lancadas: 0, confirmadas: 0, avisos: [] as string[] };
    for (const g of GRUPOS_COMPRA) {
      const nomes = (rg as { nome: string; grupo: string }[]).filter((r) => r.grupo === g).map((r) => r.nome);
      const deles = e.lancamentos.filter((l) => l.valor < 0 && nomes.some((n) => casa(n, nomeDo(l.descricao))));
      if (!deles.length) continue;
      const r = await lancarComprasDoBanco(lojaId, deles, g);
      tot.lancadas += r.lancadas; tot.confirmadas += r.confirmadas; tot.avisos.push(...r.avisos);
    }
    compras = textoCompras(tot);
  }

  revalidatePath("/", "layout");
  const novos = (depois ?? 0) - (antes ?? 0);
  const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const fds = [...mudar.keys()].sort().map(dm);
  return { ok: true, msg: `Extrato de ${dm(datas[0])} a ${dm(datas.at(-1)!)}: ${novos} lançamentos novos${e.lancamentos.length - novos > 0 ? `, ${e.lancamentos.length - novos} já estavam no site` : ""}.${fds.length ? ` O que o banco lançou depois do fim de semana foi para o dia em que aconteceu (${fds.join(" e ")}).` : ""}${compras ? " Compras: " + compras + "." : ""}` };
}

/** Busca o extrato direto no banco (Open Finance pelo Pluggy): os últimos 35 dias. O que já está no site não entra de novo. */
export async function buscarNoBanco(): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente buscam o extrato." };
  if (!openFinanceLigado()) return { ok: false, erro: "O Open Finance ainda não está ligado: faltam as chaves do Pluggy na Vercel." };
  const ate = hojeISO(), de = somarDias(ate, -35);
  let r;
  try { r = await extratoOpenFinance(de, ate); } catch (e) { return { ok: false, erro: (e as Error).message }; }
  const supabase = await supabaseServidor();
  const lojaId = sessao.loja.id;
  const { data: ja, error: e1 } = await supabase.from("extrato_lancamentos").select("data, valor").eq("loja_id", lojaId).gte("data", de).lte("data", ate);
  if (e1) return { ok: false, erro: /extrato_lancamentos/.test(e1.message) ? FALTA : "Não foi possível ler o extrato do site: " + e1.message };
  const novos = soOsNovos(r.transacoes.filter((t) => t.valor !== 0), (ja ?? []) as { data: string; valor: number }[]);
  for (let i = 0; i < novos.length; i += 500) {
    const lote = novos.slice(i, i + 500).map((t) => ({ loja_id: lojaId, chave: "of|" + t.id, data: t.data, valor: t.valor, descricao: t.descricao, por: "Open Finance" }));
    const { error } = await supabase.from("extrato_lancamentos").upsert(lote, { onConflict: "loja_id,chave", ignoreDuplicates: true });
    if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  }
  if (r.conta.saldo != null) await supabase.from("saldos_banco").upsert({ loja_id: lojaId, data: ate, saldo: r.conta.saldo }, { onConflict: "loja_id,data" });
  revalidatePath("/", "layout");
  return { ok: true, msg: `Banco consultado: ${novos.length} ${novos.length === 1 ? "lançamento novo" : "lançamentos novos"} dos últimos 35 dias${r.conta.saldo != null ? `, saldo atualizado` : ""}.` };
}

/** Responde o que um nome é. Vale para todos os lançamentos dele (agora e nos próximos extratos). */
export async function responderNome(descricao: string, grupo: string): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente respondem." };
  if (![...ENTRADAS, ...SAIDAS].includes(grupo as never)) return { ok: false, erro: "Escolha uma opção." };
  const nome = nomeDo(descricao);
  if (nome.length < 3) return { ok: false, erro: "Este lançamento não tem nome para lembrar." };
  const supabase = await supabaseServidor();
  // Resposta antiga de entrada guardada sem o "+": passa para o nome com "+" antes de a resposta de saída ocupar o lugar dela.
  if (!(ENTRADAS as readonly string[]).includes(grupo)) {
    const { data: velha } = await supabase.from("extrato_regras").select("grupo").eq("loja_id", sessao.loja.id).eq("nome", nome).maybeSingle();
    if (velha && (ENTRADAS as readonly string[]).includes(velha.grupo)) await supabase.from("extrato_regras").upsert({ loja_id: sessao.loja.id, nome: "+" + nome, grupo: velha.grupo, por: sessao.email, atualizado: new Date().toISOString() }, { onConflict: "loja_id,nome" });
  }
  const { error } = await supabase.from("extrato_regras").upsert({ loja_id: sessao.loja.id, nome: nomeDaRegra(nome, grupo), grupo, por: sessao.email, atualizado: new Date().toISOString() }, { onConflict: "loja_id,nome" });
  if (error) return { ok: false, erro: /extrato_regras/.test(error.message) ? FALTA : "Não foi possível salvar: " + error.message };
  const msg = GRUPOS_COMPRA.includes(grupo) ? textoCompras(await lancarComprasDoNome(sessao.loja.id, descricao, grupo)) : undefined;
  revalidatePath("/", "layout");
  return { ok: true, msg };
}

/** Muda o grupo de um lançamento só (sem mudar a regra do nome). */
export async function corrigirLancamento(chave: string, grupo: string | null): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente corrigem." };
  if (grupo && ![...ENTRADAS, ...SAIDAS].includes(grupo as never)) return { ok: false, erro: "Escolha uma opção." };
  const supabase = await supabaseServidor();
  const { data: l, error } = await supabase.from("extrato_lancamentos").update({ grupo, por: sessao.email }).eq("loja_id", sessao.loja.id).eq("chave", chave).select("chave, data, valor, descricao").maybeSingle();
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  const msg = grupo && l && GRUPOS_COMPRA.includes(grupo) ? textoCompras(await lancarComprasDoBanco(sessao.loja.id, [{ ...l, valor: Number(l.valor) }], grupo)) : undefined;
  revalidatePath("/", "layout");
  return { ok: true, msg };
}

const FALTA_CHECK = "Falta a etapa 20 do banco de dados: no Supabase, abra SQL Editor, cole o arquivo supabase/migrations/0020_conciliacao_checklist.sql e clique em Run.";

/** Resposta a um item do relatório da semana (✓ confere / ✗ não confere), com comentário opcional.
 * Quando o ✓ tem uma ação (marcar boletos como pagos, responder o que é um nome), ela é feita junto. */
export async function responderCheck(semana: string, chave: string, resposta: "ok" | "nao" | null, comentario: string, acao?: AcaoCheck): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente respondem." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semana) || !chave || chave.length > 300) return { ok: false, erro: "Item inválido." };
  const supabase = await supabaseServidor();
  const avisos: string[] = [];
  if (resposta === "ok" && acao?.tipo === "marcarPagos") {
    const r = await marcarPagoVarios(acao.ids, true);
    if (!r.ok) return { ok: false, erro: r.erro };
    if (r.aviso) avisos.push(r.aviso);
  }
  if (resposta === "ok" && acao?.tipo === "responderNome") {
    const r = await responderNome(acao.descricao, acao.grupo);
    if (!r.ok) return { ok: false, erro: r.erro };
    if (r.msg) avisos.push(r.msg);
  }
  const { error } = resposta === null
    ? await supabase.from("conciliacao_checks").delete().eq("loja_id", sessao.loja.id).eq("semana", semana).eq("chave", chave)
    : await supabase.from("conciliacao_checks").upsert({ loja_id: sessao.loja.id, semana, chave, resposta, comentario: comentario.trim().slice(0, 500) || null, por: sessao.email, em: new Date().toISOString() }, { onConflict: "loja_id,semana,chave" });
  if (error) return { ok: false, erro: /conciliacao_checks|does not exist|schema cache/i.test(error.message) ? FALTA_CHECK : "Não foi possível salvar: " + error.message };
  revalidatePath("/banco/conciliacao");
  return { ok: true, msg: avisos.join(" · ") || undefined };
}
