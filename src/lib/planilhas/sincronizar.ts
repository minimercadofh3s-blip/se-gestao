import "server-only";
// Puxa as planilhas do Google para o banco de dados do site:
// - Fluxo de Caixa (abas "Fluxo Mmm/aa") → fechamentos do dia (Vendas);
// - Compras de cada mês (aba BASE DE NOTAS) → boletos.
// Regra: um dia ou boleto só é regravado quando muda na planilha. Assim vale o que foi alterado por último:
// uma correção feita no site fica como está até alguém mudar aquela linha na planilha.
import { supabaseServidor } from "../supabase/servidor";
import { abasDaPlanilha, FaltaChaveGoogle, lerFaixas, notasDasFaixas } from "./google";
import { hashDia, lerAbaFluxo, mesDaAba, type DiaPlanilha } from "./lerFluxo";
import { chaveFornecedor, juntarMeses, lerBaseDeNotas, type LinhaNota } from "./lerCompras";

export type ResultadoLeitura = { ok: boolean; mensagem: string };
export type PlanilhaLigada = { tipo: string; planilha_id: string; ultima_leitura: string | null; ultimo_erro: string | null };

const INTERVALO_MIN = 10; // leitura automática: no máximo a cada 10 minutos
type Supa = Awaited<ReturnType<typeof supabaseServidor>>;

/** Planilhas ligadas à loja (vazio se a etapa 5 ainda não foi rodada). */
export async function planilhasDaLoja(lojaId: string): Promise<PlanilhaLigada[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("planilhas_loja").select("tipo, planilha_id, ultima_leitura, ultimo_erro")
    .eq("loja_id", lojaId).order("tipo");
  return error ? [] : ((data ?? []) as PlanilhaLigada[]);
}

export async function planilhaDoFluxo(lojaId: string) {
  return (await planilhasDaLoja(lojaId)).find((p) => p.tipo === "fluxo") ?? null;
}

const erroDoBanco = (msg: string) =>
  /hash_planilha|chave_planilha|pagar_em|origem/.test(msg) ? "Falta rodar a etapa nova do banco de dados no Supabase." : msg;

// ───────────────────────── Fluxo de Caixa ─────────────────────────
async function sincronizarFluxo(supabase: Supa, lojaId: string, planilhaId: string): Promise<{ msg: string; avisos: string[] }> {
  const abas = (await abasDaPlanilha(planilhaId)).map((t) => ({ t, mes: mesDaAba(t) })).filter((a) => a.mes);
  const faixas = abas.map((a) => `'${a.t.replace(/'/g, "''")}'!A1:Z45`);
  const avisos: string[] = [];
  const [conteudo, notas] = await Promise.all([
    lerFaixas(planilhaId, faixas),
    notasDasFaixas(planilhaId, faixas).catch((e) => { avisos.push("comentários das células não lidos (" + (e instanceof Error ? e.message : "erro") + ")"); return new Map<string, string[][]>(); }),
  ]);
  const dias: DiaPlanilha[] = [];
  abas.forEach((a, i) => {
    const r = lerAbaFluxo(a.mes!, conteudo[i], notas.get(a.t));
    dias.push(...r.dias);
    avisos.push(...r.avisos.map((x) => a.t + " " + x));
  });
  if (!dias.length) throw new Error("Não achei nenhum dia lançado nas abas Fluxo da planilha.");

  const datas = dias.map((d) => d.data).sort();
  const { data: existentes, error: e1 } = await supabase.from("fechamentos").select("data, hash_planilha")
    .eq("loja_id", lojaId).gte("data", datas[0]).lte("data", datas[datas.length - 1]);
  if (e1) throw new Error(erroDoBanco(e1.message));
  const antes = new Map((existentes ?? []).map((f) => [f.data as string, f.hash_planilha as string | null]));
  const mudaram = dias.filter((d) => antes.get(d.data) !== hashDia(d));
  // Dia com comentários na planilha: os comentários vão para a observação. Sem comentários: a observação fica como está.
  for (const lote of [mudaram.filter((d) => d.observacao), mudaram.filter((d) => !d.observacao)]) {
    if (!lote.length) continue;
    const { error } = await supabase.from("fechamentos").upsert(
      lote.map((d) => ({ loja_id: lojaId, data: d.data, ...d.valores, ...(d.observacao ? { observacao: d.observacao } : {}), origem: "planilha", hash_planilha: hashDia(d) })),
      { onConflict: "loja_id,data" },
    );
    if (error) throw new Error(erroDoBanco(error.message));
  }
  return { msg: mudaram.length ? `${mudaram.length} dia(s) do fluxo atualizado(s)` : "", avisos };
}

// ───────────────────────── Compras (BASE DE NOTAS) ─────────────────────────
type BoletoBanco = {
  id: string; fornecedor: string; documento: string | null; valor: number; vencimento: string; pago: boolean;
  chave_planilha: string | null; hash_planilha: string | null;
};

const diasEntre = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

function camposDoBoleto(n: LinhaNota) {
  return {
    fornecedor: n.fornecedor, documento: n.documento || null, valor: n.valor, vencimento: n.vencimento,
    pagar_em: n.pagarEm && n.pagarEm !== n.vencimento ? n.pagarEm : null, forma: n.forma,
    observacao: n.observacao || null,
  };
}

async function sincronizarCompras(supabase: Supa, lojaId: string, planilhas: PlanilhaLigada[]): Promise<{ msg: string; avisos: string[] }> {
  const meses: { mes: string; notas: LinhaNota[] }[] = [];
  const avisos: string[] = [];
  for (const p of planilhas) {
    const mes = p.tipo.slice("compras-".length);
    const [linhas] = await lerFaixas(p.planilha_id, ["'BASE DE NOTAS'!A1:J2000"]);
    const r = lerBaseDeNotas(linhas);
    meses.push({ mes, notas: r.notas });
    avisos.push(...r.avisos.slice(0, 5).map((x) => `Compras ${mes.slice(5)}/${mes.slice(0, 4)} ${x}`));
  }
  const notas = juntarMeses(meses);

  const { data, error } = await supabase.from("boletos")
    .select("id, fornecedor, documento, valor, vencimento, pago, chave_planilha, hash_planilha").eq("loja_id", lojaId);
  if (error) throw new Error(erroDoBanco(error.message));
  const banco = (data ?? []).map((b) => ({ ...b, valor: Number(b.valor) })) as BoletoBanco[];
  const porChave = new Map(banco.filter((b) => b.chave_planilha).map((b) => [b.chave_planilha!, b]));
  const soltos = banco.filter((b) => !b.chave_planilha); // lançados no site ou importados antes

  let novos = 0, alterados = 0, removidos = 0;
  const vistos = new Set<string>();
  const gravar: Record<string, unknown>[] = [];
  const linha = (id: string, n: (typeof notas)[number], pago: boolean) => ({
    id, loja_id: lojaId, ...camposDoBoleto(n), pago, origem: "planilha", chave_planilha: n.chave, hash_planilha: n.hash,
  });
  for (const n of notas) {
    vistos.add(n.chave);
    const ja = porChave.get(n.chave);
    if (ja) {
      if (ja.hash_planilha === n.hash) continue; // linha igual: mantém o que está no site
      gravar.push(linha(ja.id, n, n.pago || ja.pago));
      alterados++;
      continue;
    }
    // Boleto já lançado no site (ou importado antes) com o mesmo fornecedor e valor: adota em vez de duplicar.
    const f = chaveFornecedor(n.fornecedor);
    const adotar = soltos
      .filter((b) => b.valor === n.valor && diasEntre(b.vencimento, n.vencimento) <= 40)
      .filter((b) => { const g = chaveFornecedor(b.fornecedor); return g === f || g.includes(f) || f.includes(g); })
      .sort((x, y) => diasEntre(x.vencimento, n.vencimento) - diasEntre(y.vencimento, n.vencimento))[0];
    if (adotar) {
      soltos.splice(soltos.indexOf(adotar), 1);
      gravar.push(linha(adotar.id, n, n.pago || adotar.pago));
      alterados++;
    } else {
      gravar.push(linha(crypto.randomUUID(), n, n.pago));
      novos++;
    }
  }
  for (let i = 0; i < gravar.length; i += 200) {
    const { error: e } = await supabase.from("boletos").upsert(gravar.slice(i, i + 200), { onConflict: "id" });
    if (e) throw new Error(erroDoBanco(e.message));
  }
  // Linha apagada da planilha: o boleto que veio dela sai do site também (só os que vieram da planilha).
  const sumiram = banco.filter((b) => b.chave_planilha && !vistos.has(b.chave_planilha));
  if (sumiram.length) {
    const { error: e } = await supabase.from("boletos").delete().in("id", sumiram.map((b) => b.id)).eq("loja_id", lojaId);
    if (e) throw new Error(erroDoBanco(e.message));
    removidos = sumiram.length;
  }
  const partes = [novos && `${novos} boleto(s) novo(s)`, alterados && `${alterados} atualizado(s)`, removidos && `${removidos} removido(s) porque saíram da planilha`].filter(Boolean);
  return { msg: partes.join(", "), avisos };
}

// ───────────────────────── Leitura de todas ─────────────────────────
/** Lê todas as planilhas ligadas agora (botão "Atualizar das planilhas"). */
export async function lerPlanilhas(lojaId: string): Promise<ResultadoLeitura> {
  const supabase = await supabaseServidor();
  const ligadas = await planilhasDaLoja(lojaId);
  if (!ligadas.length) return { ok: false, mensagem: "Nenhuma planilha ligada: falta rodar no Supabase o arquivo novo do banco de dados." };

  const registrar = (tipos: string[], erro: string | null) =>
    supabase.from("planilhas_loja").update({ ultima_leitura: new Date().toISOString(), ultimo_erro: erro })
      .eq("loja_id", lojaId).in("tipo", tipos);

  const feitos: string[] = [];
  const erros: string[] = [];
  const avisos: string[] = [];
  const fluxo = ligadas.find((p) => p.tipo === "fluxo");
  const compras = ligadas.filter((p) => p.tipo.startsWith("compras-"));
  const etapas: [string, PlanilhaLigada[], () => Promise<{ msg: string; avisos: string[] }>][] = [];
  if (fluxo) etapas.push(["Fluxo de Caixa", [fluxo], () => sincronizarFluxo(supabase, lojaId, fluxo.planilha_id)]);
  if (compras.length) etapas.push(["Compras", compras, () => sincronizarCompras(supabase, lojaId, compras)]);

  for (const [nome, pls, rodar] of etapas) {
    try {
      const r = await rodar();
      if (r.msg) feitos.push(r.msg);
      avisos.push(...r.avisos);
      await registrar(pls.map((p) => p.tipo), r.avisos.length ? r.avisos.join("; ").slice(0, 500) : null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "erro ao ler";
      if (e instanceof FaltaChaveGoogle) return { ok: false, mensagem: msg };
      erros.push(nome + ": " + msg);
      await registrar(pls.map((p) => p.tipo), msg);
    }
  }
  const texto = [feitos.length ? feitos.join("; ") + "." : "Tudo igual às planilhas.",
    avisos.length ? "Atenção: " + avisos.slice(0, 3).join("; ") + "." : "",
    erros.length ? "Não deu para ler: " + erros.join("; ") + "." : ""].filter(Boolean).join(" ");
  return { ok: !erros.length, mensagem: texto };
}

/** Leitura automática ao abrir o sistema: só se a última foi há mais de 10 minutos. Nunca trava a página. */
export async function lerPlanilhasSeAntigas(lojaId: string): Promise<void> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return;
  try {
    const ligadas = await planilhasDaLoja(lojaId);
    const limite = Date.now() - INTERVALO_MIN * 60_000;
    if (!ligadas.some((p) => !p.ultima_leitura || new Date(p.ultima_leitura).getTime() < limite)) return;
    await Promise.race([lerPlanilhas(lojaId), new Promise((r) => setTimeout(r, 9000))]);
  } catch {
    // a página abre com o que já está no banco
  }
}
