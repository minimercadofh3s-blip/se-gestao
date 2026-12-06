"use server";
// Banco › Conciliação: anexar o extrato OFX do Itaú e responder o que cada saída é.
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { ENTRADAS, SAIDAS, nomeDaRegra, nomeDo } from "@/lib/extrato/classificar";
import { lerOfx } from "@/lib/extrato/ofx";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type ResultadoExtrato = { ok: boolean; erro?: string; msg?: string };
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
  const datas = e.lancamentos.map((l) => l.data).sort();
  const { count: antes } = await supabase.from("extrato_lancamentos").select("chave", { count: "exact", head: true }).eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas.at(-1)!);
  for (let i = 0; i < e.lancamentos.length; i += 500) {
    const lote = e.lancamentos.slice(i, i + 500).map((l) => ({ loja_id: lojaId, chave: l.chave, data: l.data, valor: l.valor, descricao: l.descricao, por: sessao.email }));
    const { error } = await supabase.from("extrato_lancamentos").upsert(lote, { onConflict: "loja_id,chave", ignoreDuplicates: true });
    if (error) return { ok: false, erro: /extrato_lancamentos/.test(error.message) ? FALTA : "Não foi possível salvar: " + error.message };
  }
  const { count: depois } = await supabase.from("extrato_lancamentos").select("chave", { count: "exact", head: true }).eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas.at(-1)!);
  // Saldo de cada dia do extrato (e o saldo atual da conta) viram o saldo do banco no site.
  const saldos = [...e.saldos];
  if (e.saldoAtual && (!e.ate || e.saldoAtual.data >= e.ate)) saldos.push(e.saldoAtual);
  if (saldos.length) await supabase.from("saldos_banco").upsert(saldos.map((s) => ({ loja_id: lojaId, data: s.data, saldo: s.saldo })), { onConflict: "loja_id,data" });

  revalidatePath("/", "layout");
  const novos = (depois ?? 0) - (antes ?? 0);
  const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  return { ok: true, msg: `Extrato de ${dm(datas[0])} a ${dm(datas.at(-1)!)}: ${novos} lançamentos novos${e.lancamentos.length - novos > 0 ? `, ${e.lancamentos.length - novos} já estavam no site` : ""}.` };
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
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Muda o grupo de um lançamento só (sem mudar a regra do nome). */
export async function corrigirLancamento(chave: string, grupo: string | null): Promise<ResultadoExtrato> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!GESTOR.includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente corrigem." };
  if (grupo && ![...ENTRADAS, ...SAIDAS].includes(grupo as never)) return { ok: false, erro: "Escolha uma opção." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("extrato_lancamentos").update({ grupo, por: sessao.email }).eq("loja_id", sessao.loja.id).eq("chave", chave);
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
