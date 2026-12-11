// DDA do Itaú: lê o PDF "Boletos Recebidos (DDA)" e concilia com os boletos lançados no site.
// Funções puras (sem banco), para poder testar com o PDF de exemplo.
import { categoriaProvavel } from "@/lib/whatsapp/entender";

export type ItemPdf = { pagina: number; x: number; y: number; texto: string };
export type TituloDda = {
  beneficiario: string; cnpj: string; vencimento: string; documento: string; valor: number;
  codigo: string; tipo: string; banco: string;
  /** "Boleto proposta": só vira dívida se a loja aceitar (muito usado em cobrança indevida). */
  proposta: boolean;
};
export type LeituraDda = { titulos: TituloDda[]; emitidoEm: string; qtdInformada: number | null };

const COLUNAS: [string, RegExp][] = [
  ["codigo", /^cod/i], ["pagador", /^pagador/i], ["beneficiario", /^benefici/i], ["cnpj", /^cpf/i], ["venc", /^venc/i],
  ["doc", /^n[ºo°]/i], ["ateVenc", /^at[ée]/i], ["aPagar", /^a pagar/i], ["tipo", /^tipo/i], ["banco", /^banco/i], ["obs", /^observa/i],
];
const RE_DOC = /^(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})$/;
const valorBR = (s: string) => { const m = s.replace(/\s/g, "").match(/(\d{1,3}(?:\.\d{3})*,\d{2})/); return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : NaN; };
const dataISO = (s: string) => { const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

/** Lê a tabela do DDA copiada do site do Itaú e colada (colunas separadas por tabulação):
 *  Beneficiário | CPF/CNPJ | N° doc. | Vencimento | A pagar | … Acha as colunas pelo cabeçalho; sem cabeçalho, usa essa ordem. */
export function lerDdaTexto(txt: string): LeituraDda {
  const linhas = txt.replace(/\r/g, "").split("\n").map((l) => (l.includes("\t") ? l.split("\t") : l.split(/\s{2,}/)).map((c) => c.trim())).filter((l) => l.some(Boolean));
  const cab = linhas.find((l) => l.some((c) => /^benefici/i.test(c)));
  const col = (re: RegExp, padrao: number) => { const k = cab ? cab.findIndex((c) => re.test(c)) : -1; return k >= 0 ? k : padrao; };
  const iB = col(/^benefici/i, 0), iC = col(/^cpf|^cnpj/i, 1), iD = col(/^n[ºo°]/i, 2), iV = col(/^venc/i, 3), iP = col(/^a pagar|^valor/i, 4);
  const titulos: TituloDda[] = [];
  for (const l of linhas) {
    if (l === cab) continue;
    const cnpj = (l[iC] ?? "").trim(), vencimento = dataISO(l[iV] ?? "");
    const bruto = (l[iP] ?? "").replace(/[R$\s]/g, "");
    const valor = bruto.includes(",") ? Number(bruto.replace(/\./g, "").replace(",", ".")) : Number(bruto);
    if (!RE_DOC.test(cnpj) || !vencimento || !(valor > 0)) continue;
    const doc = (l[iD] ?? "").trim();
    titulos.push({ beneficiario: (l[iB] ?? "").trim(), cnpj, vencimento, documento: doc === "0" || doc === "-" ? "" : doc, valor: Math.round(valor * 100) / 100, codigo: "", tipo: "", banco: "", proposta: false });
  }
  return { titulos, emitidoEm: "", qtdInformada: null };
}

/** Lê a tabela do PDF. Cada boleto tem uma linha com o CNPJ; os outros pedaços vão para o boleto mais perto. */
export function lerDda(itens: ItemPdf[]): LeituraDda {
  const emitido = itens.find((i) => /^Emitido em/i.test(i.texto))?.texto ?? "";
  const em = emitido.match(/(\d{2}\/\d{2}\/\d{4}) às (\d{2}:\d{2})/);
  const qtd = emitido.match(/(\d+)\s*boleto/i);
  const titulos: TituloDda[] = [];
  let cols: { nome: string; x: number }[] = [];
  for (const pag of [...new Set(itens.map((i) => i.pagina))].sort((a, b) => a - b)) {
    const daPag = itens.filter((i) => i.pagina === pag);
    const cab = daPag.find((i) => /^benefici[áa]rio$/i.test(i.texto));
    let topo = Infinity;
    if (cab) {
      const linha = daPag.filter((i) => Math.abs(i.y - cab.y) < 3);
      const novas = linha.map((i) => ({ nome: COLUNAS.find(([, re]) => re.test(i.texto))?.[0] ?? "", x: i.x })).filter((c) => c.nome);
      if (novas.length >= 5) cols = novas.sort((a, b) => a.x - b.x);
      topo = cab.y - 3;
    }
    if (!cols.length) continue;
    const coluna = (x: number) => [...cols].reverse().find((c) => x + 4 >= c.x)?.nome ?? "";
    const corpo = daPag.filter((i) => i.y < topo).map((i) => ({ ...i, col: coluna(i.x) }))
      // rodapé e textos soltos à esquerda (fora das colunas) não entram
      .filter((i) => i.col && !(i.col === "codigo" && !/^\d{10,}$/.test(i.texto.replace(/\s/g, ""))));
    const ancoras = corpo.filter((i) => i.col === "cnpj" && RE_DOC.test(i.texto));
    const grupos = ancoras.map(() => [] as typeof corpo);
    for (const i of corpo) {
      let k = -1, d = Infinity;
      ancoras.forEach((a, j) => { const dd = Math.abs(a.y - i.y); if (dd < d) { d = dd; k = j; } });
      if (k >= 0 && d < 40) grupos[k].push(i);
    }
    grupos.forEach((g, j) => {
      const de = (c: string) => g.filter((i) => i.col === c).sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.texto);
      const valor = valorBR(de("aPagar").join(" ")) || valorBR(de("ateVenc").join(" "));
      const vencimento = dataISO(de("venc").join(" "));
      if (!(valor > 0) || !vencimento) return;
      const tipo = de("tipo").join(" ").replace(/\s+/g, " ");
      titulos.push({
        beneficiario: de("beneficiario").join(" ").replace(/\s+/g, " ").trim(),
        cnpj: ancoras[j].texto, vencimento, valor,
        documento: de("doc").join("").replace(/\s/g, "").replace(/^0+$/, ""),
        codigo: de("codigo").join("").replace(/\D/g, ""), tipo, banco: de("banco").join(""),
        proposta: /proposta/i.test(tipo),
      });
    });
  }
  return { titulos, emitidoEm: em ? `${dataISO(em[1])} ${em[2]}` : "", qtdInformada: qtd ? Number(qtd[1]) : null };
}

// ─────────────── Conciliação ───────────────
export type BoletoSite = { id: string; fornecedor: string; documento: string; valor: number; vencimento: string; pago: boolean; forma: string; dda: boolean };
export type Par = { t: TituloDda; b: BoletoSite; motivo: string };
export type Conciliacao = { conciliados: Par[]; conferir: Par[]; semLancamento: TituloDda[]; foraDoDda: BoletoSite[]; de: string; ate: string };

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const VAZIAS = new Set(["LTDA", "ME", "EPP", "SA", "S/A", "EIRELI", "COM", "COMERCIO", "COMERCIAL", "COML", "IND", "INDUSTRIA", "DE", "DO", "DA", "DOS", "DAS", "E", "BRASIL", "DISTRIBUICAO", "DISTRIBUIDORA", "IMP", "EXP", "PRODUTOS", "ALIMENTOS", "SERVICOS"]);
const palavras = (s: string) => new Set(sem(s).split(/[^A-Z0-9]+/).filter((p) => p.length >= 3 && !VAZIAS.has(p)));
const diasEntre = (a: string, b: string) => Math.abs(Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5;

/** Nome no banco (razão social) → nome usado na loja, para não acusar "outro nome" à toa. */
const APELIDOS: [RegExp, string][] = [
  [/^WMS SUPERM/, "ATACADAO"], [/^TJC PANIFICACAO/, "VENEZA"], [/^SPAL\b/, "COCA COLA"], [/^CBX COMERCIO/, "BERTI"],
  [/^MULTIPLIKE/, "PETROPOLIS"], [/^BANCO BRADESCO/, "BRADESCO"],
];
const comApelido = (nome: string) => { const n = sem(nome); const a = APELIDOS.find(([re]) => re.test(n)); return a ? `${nome} ${a[1]}` : nome; };

function comparar(t: TituloDda, b: BoletoSite) {
  const nums = (b.documento.match(/\d{4,}/g) ?? []);
  const doc = !!t.documento && nums.some((n) => t.documento.includes(n.replace(/^0+/, "")));
  const pb = palavras(b.fornecedor), pt = palavras(comApelido(t.beneficiario));
  const nome = [...pb].some((p) => pt.has(p) || [...pt].some((q) => q.length >= 4 && (q.startsWith(p) || p.startsWith(q))));
  const dias = diasEntre(t.vencimento, b.vencimento);
  return { doc, nome, dias };
}

/** Casa cada boleto do DDA com um boleto do site: mesmo valor e (mesmo documento, ou mesmo nome, ou vencimento até 3 dias). */
export function conciliarDda(titulos: TituloDda[], boletos: BoletoSite[], periodo?: { de: string; ate: string }): Conciliacao {
  const usados = new Set<string>();
  const conciliados: Par[] = [], conferir: Par[] = [], semLancamento: TituloDda[] = [];
  for (const t of [...titulos].sort((a, b) => b.valor - a.valor)) {
    const cands = boletos.filter((b) => !usados.has(b.id) && Math.abs(b.valor - t.valor) < 0.01)
      .map((b) => ({ b, ...comparar(t, b) }))
      .map((c) => ({ ...c, pontos: (c.doc ? 4 : 0) + (c.nome ? 2 : 0) + (c.dias <= 3 ? 2 : c.dias <= 10 ? 1 : 0) }))
      .sort((a, b) => b.pontos - a.pontos || a.dias - b.dias);
    const c = cands[0];
    if (c && (c.doc || (c.nome && c.dias <= 10) || (c.dias <= 3 && cands.filter((x) => x.dias <= 3).length === 1 && c.nome))) {
      usados.add(c.b.id);
      conciliados.push({ t, b: c.b, motivo: c.doc ? "mesmo valor e número do documento" : c.dias <= 3 ? "mesmo valor, fornecedor e vencimento" : "mesmo valor e fornecedor, vencimento diferente" });
    } else if (c && c.dias <= 40) {
      usados.add(c.b.id);
      conferir.push({ t, b: c.b, motivo: c.nome ? "mesmo valor e fornecedor, vencimento distante" : "mesmo valor, mas o nome do fornecedor é diferente" });
    } else semLancamento.push(t);
  }
  const datas = titulos.map((t) => t.vencimento).sort();
  const de = periodo?.de || datas[0] || "", ate = periodo?.ate || datas[datas.length - 1] || "";
  const foraDoDda = boletos.filter((b) => !usados.has(b.id) && !b.pago && b.forma === "Boleto" && b.vencimento >= de && b.vencimento <= ate)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor);
  return { conciliados, conferir, semLancamento, foraDoDda, de, ate };
}

/** Categoria sugerida para lançar um boleto do DDA que não estava no site. */
export function categoriaDoDda(t: TituloDda): { categoria: string; conta: string } {
  const n = sem(t.beneficiario);
  if (/ALARME|SEGURANCA|MONITORAMENTO|CAMERA/.test(n)) return { categoria: "Serviços e sistemas", conta: "Monitoramento / alarme / câmeras" };
  if (/\bPONTO\b|MAM LABS/.test(n)) return { categoria: "Serviços e sistemas", conta: "Sistema de ponto" };
  if (/SOFTWARE|SISTEMA|TECNOLOGIA|INFORMATICA/.test(n)) return { categoria: "Serviços e sistemas", conta: "" };
  if (/CONSULTORIA|ASSESSORIA/.test(n)) return { categoria: "Serviços e sistemas", conta: "" };
  if (/DEDETIZ/.test(n)) return { categoria: "Serviços e sistemas", conta: "Dedetização" };
  const c = categoriaProvavel(t.beneficiario, "");
  if (c.categoria !== "Outras despesas") return c;
  return /duplicata mercantil/i.test(t.tipo) && !t.proposta ? { categoria: "Mercadoria", conta: "" } : c;
}

// ─────────────── Boletos no banco e fora do site (guardados com situação e comentário) ───────────────
export const SITUACOES_DDA: [string, string][] = [
  ["pendente", "Pendente de análise"],
  ["analise", "Em análise"],
  ["cancelado", "Cancelado pelo beneficiário"],
  ["fraude", "Suspeita de fraude · não pagar"],
  ["nao_reconhecido", "Não reconhecido · não pagar"],
  ["pago_fora", "Pago por outro meio"],
];
/** Motivos para excluir do site um boleto em aberto (Boletos › 📎 › Excluir boleto). */
export const MOTIVOS_EXCLUIR: [string, string][] = [
  ["cancelado", "Cancelado pelo beneficiário"],
  ["fraude", "Suspeita de fraude"],
  ["nao_reconhecido", "Não reconhecido"],
  ["engano", "Lançado por engano ou em duplicidade"],
];
export const RESOLVIDAS = ["cancelado", "fraude", "nao_reconhecido", "pago_fora"];
/** Chave do boleto do DDA: o código de barras; sem ele, CNPJ | vencimento | valor. */
export const chaveDda = (t: Pick<TituloDda, "codigo" | "cnpj" | "vencimento" | "valor">) =>
  t.codigo && t.codigo.length >= 40 ? t.codigo : `${t.cnpj}|${t.vencimento}|${Number(t.valor).toFixed(2)}`;
export type TituloGuardado = TituloDda & { sugestao?: { categoria: string; conta: string }; chave: string; situacao: string; comentario: string; comentadoEm: string; primeiroEm: string; vistoEm: string };
