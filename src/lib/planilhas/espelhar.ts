import "server-only";
// Espelho nas planilhas de Compras (por enquanto, até o site rodar sozinho): o que é confirmado no site
// também é escrito na planilha do Google, para as duas ficarem iguais.
// - BASE DE NOTAS (planilha do mês do vencimento): uma linha por boleto lançado pelo site;
// - aba SEMANA: a compra no dia em que chegou e cada parcela no bloco "vence" do dia em que será paga.
// Tudo o que o site escreve leva a marca "(NF 123 · site)" na aba SEMANA e "(SE Gestão)" na observação da
// BASE DE NOTAS. Ao espelhar de novo (ajuste de valor, data, cancelamento), o site apaga só o que tem a marca
// dele e escreve de novo — o que você ou o Claude lançaram à mão nunca é apagado.
import { supabaseServidor } from "@/lib/supabase/servidor";
import { proximoDiaUtil } from "@/lib/datas";
import { mesmoFornecedor, naSemana } from "@/lib/conferirNotas";
import type { Parcela } from "@/lib/nfe";
import { abasComId, escreverGoogle, lerFaixas, type Celula } from "./google";
import { planilhasDaLoja } from "./sincronizar";
import { lerAbaSemana, mais, valor as lerValor } from "./lerSemana";
import { esquecerSemanas } from "./semanaCompras";
import { chaveFornecedor, lerData } from "./lerCompras";

type Supa = Awaited<ReturnType<typeof supabaseServidor>>;

const NA_HORA = new Set(["À vista", "Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Vale alimentação", "Vale refeição", "Cheque"]);
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// Número de verdade (não texto "R$ …"): senão as fórmulas de total da planilha ignoram o valor. A célula já tem formato de R$.
const reais = (v: number) => Math.round(v * 100) / 100;
/** Texto que o Google não pode transformar em data, número ou fórmula. */
const texto = (s: string) => "'" + s;
const diaBrasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);
const marcaSemana = (numero: string) => `(NF ${numero} · site)`;
const MARCA_BASE = "(SE Gestão)";
/** Boleto que o site lançou (pelo XML, pela condição escolhida ou acrescentado no ajuste), e não um que veio da planilha. */
export const boletoDoSite = (obs: string) => obs.includes(MARCA_BASE) || /lançada pelo (XML|site)|acrescentada no site/.test(obs);

const coluna = (c: number) => (c < 26 ? "" : String.fromCharCode(64 + Math.floor(c / 26))) + String.fromCharCode(65 + (c % 26));
const celula = (aba: string, r: number, c: number) => `'${aba.replace(/'/g, "''")}'!${coluna(c)}${r + 1}`;

type Escrita = { planilha: string; range: string; values: (string | number | boolean)[][] };
type Boleto = { id: string; fornecedor: string; vencimento: string; pagar_em: string | null; valor: number; pago: boolean; forma: string; observacao: string };
type Desejo = {
  numero: string; nome: string; chegou: string;
  base: { mes: string; linha: (string | number | boolean)[] }[];
  compra: { fornecedor: string; venc: string; valor: number } | null;
  vence: { data: string; fornecedor: string; valor: number }[];
};
type AbaSemana = {
  planilha: string; mes: string; titulo: string; linhas: Celula[][]; segunda: string; vence: string[]; itens: number;
  seg: number; fimVence: number;
};

/** Espelha as notas nas planilhas de Compras. Devolve um texto curto para mostrar na tela ("" se não havia o que fazer). */
export async function espelharNotas(supabase: Supa, lojaId: string, chaves: string[]): Promise<string> {
  if (!chaves.length || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "";
  try {
    const r = await espelhar(supabase, lojaId, [...new Set(chaves)]);
    esquecerSemanas();
    return r;
  } catch (e) {
    return "planilha não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}

async function espelhar(supabase: Supa, lojaId: string, chaves: string[]): Promise<string> {
  const ligadas = (await planilhasDaLoja(lojaId)).filter((p) => p.tipo.startsWith("compras-"));
  if (!ligadas.length) return "";

  // ── O que cada nota deve ter na planilha ──
  const { data: notas } = await supabase.from("notas_fiscais").select("chave, numero, cnpj_emitente, emitente, fantasia, valor, situacao, conferida_em, cancelada, formas, parcelas, emissao")
    .eq("loja_id", lojaId).in("chave", chaves);
  if (!notas?.length) return "";
  const { data: nomes } = await supabase.from("fornecedores_cnpj").select("cnpj, nome").eq("loja_id", lojaId).in("cnpj", notas.map((n) => String(n.cnpj_emitente)));
  const nomePor = new Map((nomes ?? []).map((x) => [String(x.cnpj), String(x.nome)]));
  const { data: bols } = await supabase.from("boletos").select("id, fornecedor, documento, vencimento, pagar_em, valor, pago, forma, observacao")
    .eq("loja_id", lojaId).in("documento", notas.map((n) => String(n.numero)));

  const avisos: string[] = [];
  const desejos: Desejo[] = [];
  for (const n of notas) {
    const numero = String(n.numero);
    const conf = { chave: String(n.chave), numero, emissao: String(n.emissao ?? ""), emitente: String(n.emitente), fantasia: String(n.fantasia ?? ""), nome: nomePor.get(String(n.cnpj_emitente)) ?? null, valor: Number(n.valor), parcelas: (n.parcelas ?? []) as Parcela[], situacao: n.situacao };
    const nomeBase = String(conf.nome ?? (conf.fantasia || conf.emitente)).toUpperCase();
    const meus: Boleto[] = (bols ?? []).filter((b) => String(b.documento) === numero && (String(b.fornecedor).toUpperCase() === nomeBase || mesmoFornecedor(conf, String(b.fornecedor))))
      .map((b) => ({ id: String(b.id), fornecedor: String(b.fornecedor), vencimento: String(b.vencimento), pagar_em: b.pagar_em ? String(b.pagar_em) : null, valor: Number(b.valor), pago: Boolean(b.pago), forma: String(b.forma ?? "Boleto"), observacao: String(b.observacao ?? "") }))
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const formas = (n.formas ?? []) as string[];
    const ativa = n.situacao === "chegou" && !n.cancelada && !formas.includes("Bonificação") && !formas.includes("Remessa") && !!n.conferida_em;
    const desejo: Desejo = { numero, nome: meus[0]?.fornecedor.toUpperCase() ?? nomeBase, chegou: "", base: [], compra: null, vence: [] };
    desejos.push(desejo);
    if (!ativa) continue; // cancelada, bonificação, não recebida ou desfeita: só tira o que o site tinha escrito
    let chegou = diaBrasilia(String(n.conferida_em));
    if (new Date(chegou + "T12:00:00Z").getUTCDay() === 0) chegou = mais(chegou, -1); // domingo entra no sábado
    desejo.chegou = chegou;
    const doSite = meus.filter((b) => boletoDoSite(b.observacao));
    if (meus.length && !doSite.length) continue; // os boletos vieram da planilha: ela já tem essa nota
    const aVista = !meus.length && !conf.parcelas.length && formas.length > 0 && formas.every((f) => NA_HORA.has(f));
    if (!doSite.length && !aVista) continue; // ainda sem vencimento: espelha quando o gestor informar a condição
    const fornecedor = `${desejo.nome} ${marcaSemana(numero)}`;
    if (aVista) {
      const forma = formas.find((f) => f !== "À vista") ?? "À vista";
      desejo.base.push({ mes: chegou.slice(0, 7), linha: [br(chegou), texto(desejo.nome), numero, reais(conf.valor), br(chegou), br(chegou), forma, true, texto(`NF-e ${numero}, paga à vista ${MARCA_BASE}`)] });
      desejo.compra = { fornecedor, venc: forma.toUpperCase(), valor: conf.valor };
      continue;
    }
    const total = Math.round(doSite.reduce((t, b) => t + b.valor, 0) * 100) / 100;
    doSite.forEach((b, i) => {
      const pagar = b.pagar_em ?? proximoDiaUtil(b.vencimento);
      const parc = doSite.length > 1 ? `, parcela ${i + 1}/${doSite.length}` : "";
      const desconto = conf.valor - total > 0.005 ? `, desconto do fornecedor no boleto (nota R$ ${conf.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : "";
      desejo.base.push({ mes: b.vencimento.slice(0, 7), linha: [br(chegou), texto(desejo.nome), numero, reais(b.valor), br(b.vencimento), br(pagar), b.forma || "Boleto", b.pago, texto(`NF-e ${numero}${parc}${desconto} ${MARCA_BASE}`)] });
      desejo.vence.push({ data: pagar, fornecedor: `${fornecedor}${doSite.length > 1 ? ` ${i + 1}/${doSite.length}` : ""}`, valor: b.valor });
    });
    desejo.compra = { fornecedor: doSite.length > 1 ? `${fornecedor} ${doSite.length}x` : fornecedor, venc: doSite.map((b) => ddmm(b.vencimento)).join(", "), valor: total };
  }

  // ── Lê as planilhas ligadas ──
  const numeros = new Set(desejos.map((d) => d.numero));
  const abas: AbaSemana[] = [];
  const bases = new Map<string, { id: string; linhas: Celula[][]; sheetId: number | null }>();
  await Promise.all(ligadas.map(async (p) => {
    const mes = p.tipo.slice("compras-".length);
    const ids = await abasComId(p.planilha_id);
    const semanas = ids.filter((a) => /^SEMANA\s*\d+$/i.test(a.titulo.trim()));
    const temBase = ids.find((a) => a.titulo === "BASE DE NOTAS");
    const faixas = [...semanas.map((a) => `'${a.titulo.replace(/'/g, "''")}'!A1:Y60`), ...(temBase ? ["'BASE DE NOTAS'!A1:I3000"] : [])];
    const lidas = await lerFaixas(p.planilha_id, faixas, true);
    semanas.forEach((a, i) => {
      const linhas = lidas[i].map((l) => [...l]);
      const s = lerAbaSemana(a.titulo, mes, linhas);
      const seg = linhas.findIndex((l) => String(l?.[0] ?? "").trim().toUpperCase() === "SEG");
      if (!s || seg < 2) return;
      const ini = seg + 2;
      let fimVence = ini;
      while (fimVence < linhas.length && !(String(linhas[fimVence]?.[2] ?? "").trim() === "" && lerValor(linhas[fimVence]?.[3]) > 0)) fimVence++;
      if (fimVence >= linhas.length) fimVence = Math.max(linhas.length, ini + 8);
      abas.push({ planilha: p.planilha_id, mes, titulo: a.titulo, linhas, segunda: s.segunda, vence: s.vence.map((v) => v.data), seg, fimVence,
        itens: s.dias.reduce((k, d) => k + d.compras.length, 0) + s.vence.reduce((k, d) => k + d.itens.length, 0) });
    });
    if (temBase) bases.set(mes, { id: p.planilha_id, linhas: lidas[lidas.length - 1], sheetId: temBase.sheetId });
  }));

  // ── Tira o que o site tinha escrito dessas notas ──
  const limpar: Escrita[] = [];
  const nossa = (t: Celula) => { const m = /\(NF (\d+) · site\)/.exec(String(t ?? "")); return m && numeros.has(m[1]) ? m[1] : null; };
  for (const a of abas) {
    for (let r = 1; r < a.seg - 1; r++) for (let d = 0; d < 6; d++) {
      if (nossa(a.linhas[r]?.[4 * d + 1])) { limpar.push({ planilha: a.planilha, range: `${celula(a.titulo, r, 4 * d + 1)}:${coluna(4 * d + 3)}${r + 1}`, values: [["", "", ""]] }); for (let k = 1; k <= 3; k++) a.linhas[r][4 * d + k] = ""; }
    }
    for (let r = a.seg + 2; r < a.fimVence; r++) for (let d = 0; d < 6; d++) {
      if (nossa(a.linhas[r]?.[4 * d + 2])) { limpar.push({ planilha: a.planilha, range: `${celula(a.titulo, r, 4 * d + 2)}:${coluna(4 * d + 3)}${r + 1}`, values: [["", ""]] }); a.linhas[r][4 * d + 2] = ""; a.linhas[r][4 * d + 3] = ""; }
    }
  }
  const apagarBase = new Map<string, number[]>(); // mês → linhas (índice) com a marca do site dessas notas
  for (const [mes, b] of bases) {
    b.linhas.forEach((l, r) => {
      if (r > 0 && String(l?.[8] ?? "").includes(MARCA_BASE) && numeros.has(String(l?.[2] ?? "").replace(/\D/g, ""))) apagarBase.set(mes, [...(apagarBase.get(mes) ?? []), r]);
    });
  }

  // ── Escreve o que cada nota tem agora ──
  const escrever: Escrita[] = [];
  const acrescentar = new Map<string, (string | number | boolean)[][]>(); // mês → linhas novas da BASE DE NOTAS
  const melhorAba = (cabe: (a: AbaSemana) => boolean, mesPref: string) =>
    abas.filter(cabe).sort((x, y) => y.itens - x.itens || (y.mes === mesPref ? 1 : 0) - (x.mes === mesPref ? 1 : 0))[0];
  const comprasPlanilha = abas.flatMap((a) => Array.from({ length: 6 }, (_, d) => d).flatMap((d) => {
    const out: { data: string; fornecedor: string; valor: number }[] = [];
    for (let r = 1; r < a.seg - 1; r++) {
      const f = String(a.linhas[r]?.[4 * d + 1] ?? "").trim(), v = lerValor(a.linhas[r]?.[4 * d + 3]);
      if (f && v) out.push({ data: mais(a.segunda, d), fornecedor: f, valor: v });
    }
    return out;
  }));
  let escritas = 0;
  for (const d of desejos) {
    if (!d.chegou || (!d.compra && !d.base.length)) continue;
    // Já anotada à mão na aba SEMANA (mesmo fornecedor e valor, perto da chegada)? Então não escreve na SEMANA de novo.
    const conf = { chave: "", numero: d.numero, emissao: d.chegou, emitente: d.nome, fantasia: "", nome: d.nome, valor: d.compra?.valor ?? 0, parcelas: [], situacao: "chegou" as const };
    const jaNaSemana = d.compra && naSemana(conf, comprasPlanilha.filter((c) => !/· site\)/.test(c.fornecedor)));
    if (d.compra && !jaNaSemana) {
      const a = melhorAba((x) => x.segunda <= d.chegou && d.chegou <= mais(x.segunda, 5), d.chegou.slice(0, 7));
      const dia = a ? Math.round((Date.parse(d.chegou) - Date.parse(a.segunda)) / 864e5) : -1;
      const r = a ? Array.from({ length: a.seg - 2 }, (_, k) => k + 1).find((k) => [1, 2, 3].every((c) => String(a.linhas[k]?.[4 * dia + c] ?? "").trim() === "")) : undefined;
      if (!a) avisos.push(`sem aba SEMANA do dia ${ddmm(d.chegou)}`);
      else if (r === undefined) avisos.push(`a aba ${a.titulo} está cheia no dia ${ddmm(d.chegou)}`);
      else {
        const vals = [texto(d.compra.fornecedor), texto(d.compra.venc), reais(d.compra.valor)];
        escrever.push({ planilha: a.planilha, range: `${celula(a.titulo, r, 4 * dia + 1)}:${coluna(4 * dia + 3)}${r + 1}`, values: [vals] });
        a.linhas[r] = a.linhas[r] ?? []; vals.forEach((v, k) => (a.linhas[r][4 * dia + 1 + k] = v)); a.itens++;
        for (const v of d.vence) {
          const b = melhorAba((x) => x.vence.includes(v.data), v.data.slice(0, 7));
          const k = b ? b.vence.indexOf(v.data) : -1;
          const rv = b ? Array.from({ length: b.fimVence - b.seg - 2 }, (_, j) => j + b.seg + 2).find((j) => [2, 3].every((c) => String(b.linhas[j]?.[4 * k + c] ?? "").trim() === "")) : undefined;
          if (!b) { avisos.push(`sem aba SEMANA para o vencimento de ${ddmm(v.data)}`); continue; }
          if (rv === undefined) { avisos.push(`a aba ${b.titulo} está cheia no vencimento de ${ddmm(v.data)}`); continue; }
          const vv = [texto(v.fornecedor), reais(v.valor)];
          escrever.push({ planilha: b.planilha, range: `${celula(b.titulo, rv, 4 * k + 2)}:${coluna(4 * k + 3)}${rv + 1}`, values: [vv] });
          b.linhas[rv] = b.linhas[rv] ?? []; b.linhas[rv][4 * k + 2] = vv[0]; b.linhas[rv][4 * k + 3] = vv[1]; b.itens++;
        }
      }
    }
    // A BASE DE NOTAS já tem essa nota lançada à mão (mesmo número e fornecedor)? Então não escreve de novo.
    const chaveNome = chaveFornecedor(d.nome);
    const jaNaBase = [...bases.values()].some((b) => b.linhas.some((l, r) => {
      if (r === 0 || String(l?.[8] ?? "").includes(MARCA_BASE) || String(l?.[2] ?? "").replace(/\D/g, "") !== d.numero) return false;
      const f = chaveFornecedor(String(l?.[1] ?? "").replace(/\(.*?\)/g, ""));
      return f.length > 0 && (f === chaveNome || f.startsWith(chaveNome) || chaveNome.startsWith(f));
    }));
    for (const x of jaNaBase ? [] : d.base) {
      if (!bases.has(x.mes)) { avisos.push(`falta ligar a planilha de Compras de ${x.mes.slice(5)}/${x.mes.slice(0, 4)} (boleto da NF ${d.numero})`); continue; }
      acrescentar.set(x.mes, [...(acrescentar.get(x.mes) ?? []), x.linha]);
    }
    escritas++;
  }

  // ── Grava no Google ──
  // 1) aba SEMANA: limpa o que era do site e escreve o novo (de uma vez por planilha)
  const porPlanilha = new Map<string, Escrita[]>();
  for (const w of [...limpar, ...escrever]) porPlanilha.set(w.planilha, [...(porPlanilha.get(w.planilha) ?? []), w]);
  for (const [id, ws] of porPlanilha) {
    await escreverGoogle(`${id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED", data: ws.map((w) => ({ range: w.range, values: w.values })) });
  }
  // 2) BASE DE NOTAS: apaga as linhas antigas do site (de baixo para cima) e acrescenta as novas no fim
  for (const [mes, linhas] of apagarBase) {
    const b = bases.get(mes)!;
    if (b.sheetId == null) continue;
    await escreverGoogle(`${b.id}:batchUpdate`, { requests: [...linhas].sort((x, y) => y - x).map((r) => ({ deleteDimension: { range: { sheetId: b.sheetId, dimension: "ROWS", startIndex: r, endIndex: r + 1 } } })) });
  }
  for (const [mes, linhas] of acrescentar) {
    const b = bases.get(mes)!;
    await escreverGoogle(`${b.id}/values/${encodeURIComponent("'BASE DE NOTAS'!A:I")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: linhas });
  }
  const mexeu = porPlanilha.size + apagarBase.size + acrescentar.size > 0;
  if (!mexeu && !avisos.length) return "";
  return (escritas ? "planilha de Compras atualizada" : mexeu ? "tirado da planilha de Compras" : "planilha de Compras não atualizada")
    + (avisos.length ? ` (atenção: ${[...new Set(avisos)].slice(0, 3).join("; ")})` : "");
}

// ───────────────────────── Boletos avulsos (tela Boletos) ─────────────────────────
type BoletoPlanilha = { fornecedor: string; documento: string | null; valor: number; vencimento: string };

/** Planilha de Compras onde fica o boleto: a do mês do vencimento (como o site lê: cada planilha vale do 1º dia do mês dela até a próxima). */
async function planilhaDoVencimento(lojaId: string, vencimento: string): Promise<{ id: string; mes: string } | null> {
  const ligadas = (await planilhasDaLoja(lojaId)).filter((p) => p.tipo.startsWith("compras-"))
    .map((p) => ({ id: p.planilha_id, mes: p.tipo.slice("compras-".length) })).sort((a, b) => a.mes.localeCompare(b.mes));
  return [...ligadas].reverse().find((p) => p.mes + "-01" <= vencimento) ?? null;
}

/** Acha a linha do boleto na BASE DE NOTAS (mesmo fornecedor, nº da nota, valor e vencimento). `r` conta do 0 (a linha 1 é o cabeçalho). */
function acharLinhas(linhas: Celula[][], b: BoletoPlanilha) {
  const doc = (b.documento ?? "").replace(/\D/g, "");
  const chave = chaveFornecedor(b.fornecedor.replace(/\(.*?\)/g, ""));
  return linhas.map((l, r) => ({ l, r })).filter(({ l, r }) => {
    if (r === 0) return false;
    const f = chaveFornecedor(String(l[1] ?? "").replace(/\(.*?\)/g, ""));
    return f.length > 0 && (f === chave || f.startsWith(chave) || chave.startsWith(f))
      && String(l[2] ?? "").replace(/\D/g, "") === doc
      && Math.abs(lerValor(l[3]) - b.valor) < 0.005 && lerData(l[4]) === b.vencimento;
  });
}
const marcado = (c: Celula) => c === true || /^(TRUE|VERDADEIRO|SIM)$/i.test(String(c ?? ""));

/** Marcou (ou desmarcou) pago no site: muda a coluna PAGO? da linha desse boleto na BASE DE NOTAS. */
export async function marcarPagoNaPlanilha(lojaId: string, b: BoletoPlanilha, pago: boolean): Promise<string> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "";
  try {
    const p = await planilhaDoVencimento(lojaId, b.vencimento);
    if (!p) return "planilha não atualizada: falta ligar a planilha de Compras do mês";
    const [linhas] = await lerFaixas(p.id, ["'BASE DE NOTAS'!A1:I3000"]);
    const iguais = acharLinhas(linhas, b);
    const alvo = iguais.find(({ l }) => marcado(l[7]) !== pago) ?? iguais[0];
    if (!alvo) return "planilha não atualizada: não achei esse boleto na BASE DE NOTAS";
    await escreverGoogle(`${p.id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED", data: [{ range: `'BASE DE NOTAS'!H${alvo.r + 1}`, values: [[pago]] }] });
    return "";
  } catch (e) {
    return "planilha não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}

async function apagarLinha(planilha: string, r: number) {
  const aba = (await abasComId(planilha)).find((a) => a.titulo === "BASE DE NOTAS");
  if (!aba) throw new Error("não achei a aba BASE DE NOTAS");
  await escreverGoogle(`${planilha}:batchUpdate`, { requests: [{ deleteDimension: { range: { sheetId: aba.sheetId, dimension: "ROWS", startIndex: r, endIndex: r + 1 } } }] });
}

/** Corrigiu o boleto no site: a mesma linha da BASE DE NOTAS recebe fornecedor, nota, valor, vencimento, pagar em e forma.
 *  A data da compra (A), o PAGO? (H) e a observação (I) ficam como estão. Se o vencimento mudou de mês, a linha vai para a planilha do novo mês.
 *  Devolve "" se deu certo, "nao-achei" se a linha não está na planilha, ou o aviso do erro. */
export async function corrigirNaPlanilha(lojaId: string, antes: BoletoPlanilha, depois: BoletoPlanilha & { forma: string; pagarEm: string | null }): Promise<string> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "";
  try {
    const p = await planilhaDoVencimento(lojaId, antes.vencimento);
    if (!p) return "nao-achei";
    const [linhas] = await lerFaixas(p.id, ["'BASE DE NOTAS'!A1:I3000"]);
    const alvo = acharLinhas(linhas, antes)[0];
    if (!alvo) return "nao-achei";
    const pagar = depois.pagarEm ?? (depois.vencimento === antes.vencimento ? lerData(alvo.l[5]) || proximoDiaUtil(depois.vencimento) : proximoDiaUtil(depois.vencimento));
    const meio = [texto(depois.fornecedor.toUpperCase()), depois.documento ?? "", reais(depois.valor), br(depois.vencimento), br(pagar), depois.forma];
    const novo = await planilhaDoVencimento(lojaId, depois.vencimento);
    if (novo && novo.id !== p.id) {
      const a = alvo.l[0];
      const linha = [typeof a === "string" && a ? a : "", ...meio, marcado(alvo.l[7]), texto(String(alvo.l[8] ?? ""))];
      await escreverGoogle(`${novo.id}/values/${encodeURIComponent("'BASE DE NOTAS'!A:I")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: [linha] });
      await apagarLinha(p.id, alvo.r);
      return "";
    }
    await escreverGoogle(`${p.id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED", data: [{ range: `'BASE DE NOTAS'!B${alvo.r + 1}:G${alvo.r + 1}`, values: [meio] }] });
    return "";
  } catch (e) {
    return "planilha não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}

/** Excluiu o boleto no site: apaga a linha dele na BASE DE NOTAS. Devolve "" se apagou, "nao-achei" ou o aviso do erro. */
export async function apagarDaPlanilha(lojaId: string, b: BoletoPlanilha): Promise<string> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "nao-achei";
  try {
    const p = await planilhaDoVencimento(lojaId, b.vencimento);
    if (!p) return "nao-achei";
    const [linhas] = await lerFaixas(p.id, ["'BASE DE NOTAS'!A1:I3000"]);
    const alvo = acharLinhas(linhas, b).find(({ l }) => !marcado(l[7])) ?? acharLinhas(linhas, b)[0];
    if (!alvo) return "nao-achei";
    await apagarLinha(p.id, alvo.r);
    return "";
  } catch (e) {
    return "planilha não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}

/** Boleto lançado à mão no site (tela Boletos): acrescenta a linha na BASE DE NOTAS da planilha do mês. */
export async function acrescentarBoletoNaPlanilha(lojaId: string, b: BoletoPlanilha & { forma: string; observacao: string; hoje: string }): Promise<string> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "";
  try {
    const p = await planilhaDoVencimento(lojaId, b.vencimento);
    if (!p) return "planilha não atualizada: falta ligar a planilha de Compras do mês";
    const linha = [br(b.hoje), texto(b.fornecedor.toUpperCase()), b.documento ?? "", reais(b.valor), br(b.vencimento), br(proximoDiaUtil(b.vencimento)), b.forma, false,
      texto(`${b.observacao ? b.observacao + " " : ""}${MARCA_BASE}`)];
    await escreverGoogle(`${p.id}/values/${encodeURIComponent("'BASE DE NOTAS'!A:I")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: [linha] });
    return "";
  } catch (e) {
    return "planilha não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}

/** Compra paga na hora (ex.: sangria do fechamento): escreve na aba SEMANA, no dia da compra (fornecedor, forma, valor).
 *  É dessa aba que sai a coluna "COMPRAS REALIZADA" do Fluxo de Caixa. Se já houver no dia a mesma compra (mesmo valor), não escreve de novo. */
/** Escreve a compra na aba SEMANA do dia (fornecedor, forma ou vencimento, valor). Não repete o mesmo valor no dia; Ceasa soma numa linha só. */
export async function acrescentarCompraNaSemana(lojaId: string, c: { data: string; fornecedor: string; forma: string; valor: number }): Promise<string> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return "";
  try {
    const ligadas = (await planilhasDaLoja(lojaId)).filter((p) => p.tipo.startsWith("compras-"))
      .sort((a, b) => (b.tipo.slice(8) === c.data.slice(0, 7) ? 1 : 0) - (a.tipo.slice(8) === c.data.slice(0, 7) ? 1 : 0));
    const ehCeasa = /CEASA/i.test(c.fornecedor);
    if (ehCeasa) c = { ...c, fornecedor: "CEASA" };
    for (const p of ligadas) {
      const mes = p.tipo.slice("compras-".length);
      const semanas = (await abasComId(p.planilha_id)).filter((a) => /^SEMANA\s*\d+$/i.test(a.titulo.trim()));
      if (!semanas.length) continue;
      const lidas = await lerFaixas(p.planilha_id, semanas.map((a) => `'${a.titulo.replace(/'/g, "''")}'!A1:Y60`), true);
      for (let i = 0; i < semanas.length; i++) {
        const linhas = lidas[i];
        const s = lerAbaSemana(semanas[i].titulo, mes, linhas);
        const seg = linhas.findIndex((l) => String(l?.[0] ?? "").trim().toUpperCase() === "SEG");
        if (!s || seg < 2 || c.data < s.segunda || c.data > mais(s.segunda, 5)) continue;
        const dia = Math.round((Date.parse(c.data) - Date.parse(s.segunda)) / 864e5);
        // Ceasa: uma linha só por dia ("CEASA"), somando as bancas, para caber nas 11 linhas do dia.
        if (ehCeasa) {
          const rc = Array.from({ length: seg - 2 }, (_, k) => k + 1).find((k) => /^CEASA\b/.test(String(linhas[k]?.[4 * dia + 1] ?? "").trim().toUpperCase()));
          if (rc !== undefined) {
            const atual = lerValor(linhas[rc]?.[4 * dia + 3] ?? "");
            await escreverGoogle(`${p.planilha_id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED",
              data: [{ range: `${celula(semanas[i].titulo, rc, 4 * dia + 3)}`, values: [[reais(Math.round((atual + c.valor) * 100) / 100)]] }] });
            esquecerSemanas();
            return "";
          }
        } else if (s.dias[dia]?.compras.some((x) => Math.abs(x.valor - c.valor) < 0.011)) return "";
        const r = Array.from({ length: seg - 2 }, (_, k) => k + 1).find((k) => [1, 2, 3].every((col) => String(linhas[k]?.[4 * dia + col] ?? "").trim() === ""));
        if (r === undefined) return `a aba ${semanas[i].titulo} está cheia no dia ${ddmm(c.data)}`;
        await escreverGoogle(`${p.planilha_id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED",
          data: [{ range: `${celula(semanas[i].titulo, r, 4 * dia + 1)}:${coluna(4 * dia + 3)}${r + 1}`, values: [[texto(c.fornecedor.toUpperCase()), texto(c.forma.toUpperCase()), reais(c.valor)]] }] });
        esquecerSemanas();
        return "";
      }
    }
    return `sem aba SEMANA do dia ${ddmm(c.data)}`;
  } catch (e) {
    return "aba SEMANA não atualizada: " + (e instanceof Error ? e.message : "erro");
  }
}
