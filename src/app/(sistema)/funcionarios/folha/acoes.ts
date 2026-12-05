"use server";
// Folha do mês: lê os holerites (PDF), grava o custo real de cada funcionário e as guias de FGTS e INSS.
// Só dono e gerente. Os PDFs ficam na pasta fechada "folha" do Supabase (LGPD).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { carregarEquipe } from "@/lib/funcionarios";
import { linhasDoPdf } from "@/lib/pdf";
import { CAMPOS, lerHolerites, lerValorGuia, vazio, type Linha, type ValoresFolha } from "@/lib/holerite";

export type PessoaLida = { nome: string; registrado: boolean; achou: boolean; valores: ValoresFolha; avisos: string[] };
export type RespostaLeitura = { ok: boolean; texto: string; mes?: string; pessoas?: PessoaLida[]; arquivos?: string[] };
export type Resposta = { ok: boolean; texto: string };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX = 4 * 1024 * 1024;

async function gestor() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { erro: "Faça login novamente." } as const;
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return { erro: "Só o dono e o gerente podem mexer na folha." } as const;
  return { loja: sessao.loja } as const;
}
const erroTabela = (m: string) => (/folha_|sou_gestor|bucket|not found/i.test(m) ? "Falta criar a folha no Supabase (etapa 8)." : m);

/** Passo 1: recebe os PDFs, guarda na pasta fechada e lê os valores de cada funcionário (ainda não grava a folha). */
export async function lerArquivos(_antes: RespostaLeitura | null, form: FormData): Promise<RespostaLeitura> {
  const g = await gestor();
  if ("erro" in g) return { ok: false, texto: g.erro! };
  const mes = String(form.get("mes") ?? "");
  if (!MES.test(mes)) return { ok: false, texto: "Escolha o mês." };
  const pdfs = form.getAll("pdfs").filter((f): f is File => f instanceof File && f.size > 0);
  if (!pdfs.length) return { ok: false, texto: "Escolha pelo menos um PDF de holerite." };
  const equipe = await carregarEquipe();
  if (!equipe.dados) return { ok: false, texto: "Não consegui ler a lista de funcionários da planilha." };

  const supabase = await supabaseServidor();
  const linhas: Linha[] = [];
  const arquivos: string[] = [];
  let pagina = 1;
  for (const [n, f] of pdfs.entries()) {
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return { ok: false, texto: `"${f.name}" não é PDF.` };
    if (f.size > MAX) return { ok: false, texto: `"${f.name}" passa de 4 MB.` };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const caminho = `${g.loja.id}/${mes}/holerites/${Date.now()}-${n + 1}.pdf`;
    const { error } = await supabase.storage.from("folha").upload(caminho, bytes, { contentType: "application/pdf", upsert: false });
    if (error) return { ok: false, texto: "Não consegui guardar o PDF: " + erroTabela(error.message) };
    arquivos.push(caminho);
    try {
      const lido = await linhasDoPdf(bytes.slice(), pagina);
      linhas.push(...lido.linhas);
      pagina += lido.paginas;
    } catch {
      return { ok: false, texto: `Não consegui abrir "${f.name}". Ele pode estar protegido por senha ou com defeito.` };
    }
  }
  if (!linhas.length) return { ok: false, texto: "Os PDFs não têm texto: parecem foto ou escaneados. Digite os valores à mão abaixo, ou peça ao contador o holerite em PDF gerado pelo sistema dele." };

  const lidos = lerHolerites(linhas, equipe.pessoas.map((p) => p.nome));
  const pessoas: PessoaLida[] = equipe.pessoas.map((p, i) => {
    const l = lidos[i];
    const valores = l.achou ? { ...l.valores } : { ...vazio(), salario: p.salario };
    if (!valores.beneficio) valores.beneficio = p.cesta; // cesta paga fora da folha
    if (!p.registrado) valores.fgts = 0;
    const avisos = l.achou ? l.avisos : [p.registrado ? "Não achei o holerite desta pessoa: preencha à mão." : "Sem registro (recibo): confira e preencha à mão."];
    return { nome: p.nome, registrado: p.registrado, achou: l.achou, valores, avisos };
  });
  const achados = pessoas.filter((p) => p.achou).length;
  return { ok: true, texto: `Li ${achados} de ${pessoas.length} funcionários. Confira os valores e clique em "Salvar folha".`, mes, pessoas, arquivos };
}

const num = (s: FormDataEntryValue | null) => {
  const t = String(s ?? "").trim().replace(/\s/g, "");
  if (!t) return 0;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

/** Passo 2: grava a folha do mês (valores conferidos pelo gestor). */
export async function salvarFolha(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const g = await gestor();
  if ("erro" in g) return { ok: false, texto: g.erro! };
  const mes = String(form.get("mes") ?? "");
  if (!MES.test(mes)) return { ok: false, texto: "Escolha o mês." };
  const nomes = form.getAll("nome").map(String);
  const arquivo = String(form.get("arquivos") ?? "") || null;
  const linhas = [];
  for (let i = 0; i < nomes.length; i++) {
    const v = {} as Record<keyof ValoresFolha, number>;
    for (const [k, rot] of CAMPOS) {
      const n = num(form.getAll(k)[i] ?? null);
      if (Number.isNaN(n) || n < 0) return { ok: false, texto: `${rot} de ${nomes[i]}: valor inválido.` };
      v[k] = n;
    }
    if (!v.salario && !v.horasExtras && !v.outrosProventos) continue; // linha vazia: não grava
    linhas.push({
      loja_id: g.loja.id, mes: mes + "-01", nome: nomes[i], salario: v.salario, horas_extras: v.horasExtras, domingos: v.domingos,
      beneficio: v.beneficio, outros_proventos: v.outrosProventos, inss: v.inss, irrf: v.irrf, outros_descontos: v.outrosDescontos,
      liquido: v.liquido, fgts: v.fgts, origem: String(form.getAll("origem")[i] ?? "") === "holerite" ? "holerite" : "manual", arquivo,
    });
  }
  if (!linhas.length) return { ok: false, texto: "Nenhum funcionário com valores para salvar." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("folha_mes").upsert(linhas, { onConflict: "loja_id,mes,nome" });
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  revalidatePath("/funcionarios/folha");
  return { ok: true, texto: `Folha de ${mes.slice(5)}/${mes.slice(0, 4)} salva (${linhas.length} funcionários).` };
}

/** Guia de FGTS ou INSS do mês: guarda o PDF (opcional) e o valor (digitado ou lido do PDF). */
export async function salvarGuia(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const g = await gestor();
  if ("erro" in g) return { ok: false, texto: g.erro! };
  const mes = String(form.get("mes") ?? "");
  const tipo = String(form.get("tipo") ?? "");
  if (!MES.test(mes) || !["fgts", "inss"].includes(tipo)) return { ok: false, texto: "Escolha o mês e o tipo da guia." };
  let valor = num(form.get("valor"));
  if (Number.isNaN(valor) || valor < 0) return { ok: false, texto: "Valor da guia inválido." };
  const f = form.get("pdf");
  const supabase = await supabaseServidor();
  let arquivo: string | null = null;
  if (f instanceof File && f.size > 0) {
    if (f.size > MAX) return { ok: false, texto: "O PDF passa de 4 MB." };
    const bytes = new Uint8Array(await f.arrayBuffer());
    arquivo = `${g.loja.id}/${mes}/guias/${tipo}-${Date.now()}.pdf`;
    const { error } = await supabase.storage.from("folha").upload(arquivo, bytes, { contentType: "application/pdf" });
    if (error) return { ok: false, texto: "Não consegui guardar o PDF: " + erroTabela(error.message) };
    if (!valor) {
      try { valor = lerValorGuia((await linhasDoPdf(bytes.slice())).linhas) ?? 0; } catch { valor = 0; }
    }
  }
  if (!valor) return { ok: false, texto: "Não achei o valor no PDF: digite o valor da guia." };
  const { error } = await supabase.from("folha_guias").upsert({ loja_id: g.loja.id, mes: mes + "-01", tipo, valor, ...(arquivo ? { arquivo } : {}) }, { onConflict: "loja_id,mes,tipo" });
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  revalidatePath("/funcionarios/folha");
  return { ok: true, texto: `Guia de ${tipo.toUpperCase()} salva: R$ ${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.` };
}
