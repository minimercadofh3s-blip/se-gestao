// Entende o texto lido (pelo leitor grátis do celular) das notinhas do fechamento do dia:
// fita do sistema (Relatório Completo de Sessão), Cielo por tipo de pagamento, Pix Cielo e máquina do Itaú (Laranjinha).
// As notinhas podem vir lado a lado numa foto só: primeiro separamos as colunas pela posição das palavras,
// depois cada notinha pelo título, e então lemos só os valores que o fechamento usa.
// O leitor erra dígitos de vez em quando; por isso tudo é conferido pelas somas que a própria notinha imprime
// (bandeiras × total de cada tipo, tipos × total de vendas, formas de pagamento × total da sessão).
// O que não fecha fica marcado "confira"; nunca inventamos valor. Funções puras (testáveis fora do navegador).

/** Palavra lida, com posição. `linha` = identificação da linha dada pelo leitor (ele já corrige a foto torta). */
export type Palavra = { t: string; x: number; y: number; w: number; h: number; conf: number; linha?: string };
export type EstadoLido = "lido" | "confira" | "calculado";
export type CampoLido = { valor: number; estado: EstadoLido; nota?: string };
export type LeituraNotinhas = {
  campos: Record<string, CampoLido>;  // chaves dos campos da tela (s_total, c_credito, p_valor, l_voucher…)
  achou: string[];                    // notinhas encontradas, para mostrar ("Fita do sistema", "Cielo"…)
  avisos: string[];
  sangriaFita: number | null;         // sangria total da fita, para conferir com as sangrias digitadas
};

type Linha = { texto: string; norm: string; y: number; x: number };
type Tipo = "fita" | "cielo" | "pix" | "itau";

const r2 = (v: number) => Math.round(v * 100) / 100;
const soma = (l: number[]) => r2(l.reduce((s, x) => s + x, 0));
const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;
const tirarAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const normal = (s: string) => tirarAcento(s).toUpperCase().replace(/[|“”"'`´]/g, " ").replace(/\s+/g, " ").trim();

// ───────────── 1. Colunas (notinhas lado a lado) e linhas ─────────────

const VOCAB: Record<"fita" | "cielo" | "pix" | "itau", RegExp> = {
  fita: /SESS|DINHEIRO|SUPRIMENTO|SANGRIA|ABERTURA|RECEITA|DESPESA|VALE TROCA|VENDID|FECHAMENTO|MOVIMENTAC|ESTORNO|TOTAL ITENS|TROCA|CREDITOS|ESPERAN|COMPLETO|OPERADOR|TERMINAL|SUBTOTAL|DESCONTO|ACRESCIMO|QTD\. VENDAS|FORMA PAG/,
  cielo: /BANDEIRA|BENEFICIO|REFEIC|ALIMENTAC|TOTAL VENDAS|PREPAGO|MASTERCARD|VISA|\bELO\b|TIPO DE PAGAMENTO|PLUXEE|TICKET|A VISTA/,
  pix: /\bP[I1L]X\b|PAGAMENTOS|DEVOLUC|SAQUES/,
  itau: /LARANJ|ITAU|ESTAB|IMPRESS|FILTROS|BANDEIRAS|FORMAS DE PAG|ALELO|R\$|TERM:/,
};
function tipoDominante(ls: Linha[]): Tipo | null {
  const pts: Record<Tipo, number> = { fita: 0, cielo: 0, pix: 0, itau: 0 };
  for (const l of ls) for (const t of Object.keys(VOCAB) as Tipo[]) if (VOCAB[t].test(l.norm)) pts[t]++;
  const [t, n] = (Object.entries(pts) as [Tipo, number][]).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? t : null;
}

/** Cortes verticais: faixas da foto por onde quase nenhuma palavra passa (entre as notinhas, ou entre nome e valor). */
function cortes(ps: Palavra[], largura: number): number[] {
  const N = 200, passo = largura / N, conta = new Array(N).fill(0);
  for (const p of ps) for (let b = Math.floor(p.x / passo); b <= Math.min(N - 1, Math.floor((p.x + p.w) / passo)); b++) conta[b]++;
  const limite = Math.max(2, Math.round(ps.length * 0.004)); // marca-d'água e sujeira deixam 1 ou 2
  const r: number[] = [];
  let ini = -1;
  for (let b = 0; b <= N; b++) {
    const vazio = b < N && conta[b] <= limite;
    if (vazio && ini < 0) ini = b;
    if (!vazio && ini >= 0) {
      if (b - ini >= 2 && ini > 0 && b < N) r.push(((ini + b) / 2) * passo);
      ini = -1;
    }
  }
  return r;
}

/** Separa as palavras por notinha: corta nas faixas vazias e junta de novo as faixas que são da mesma notinha
 *  (a fita do sistema tem um vão grande entre o nome e o valor). */
export function colunas(ps: Palavra[], largura: number): Palavra[][] {
  const boas = ps.filter((p) => p.t.trim() && p.conf >= 40 && p.w > 0 && p.h > 0);
  if (!boas.length) return [];
  const cs = cortes(boas, largura);
  let grupos: Palavra[][] = Array.from({ length: cs.length + 1 }, () => []);
  for (const p of boas) {
    const cx = p.x + p.w / 2;
    let i = 0;
    while (i < cs.length && cx > cs[i]) i++;
    grupos[i].push(p);
  }
  grupos = grupos.filter((g) => g.length >= 3);
  // Junta à esquerda a faixa sem título que não tem vocabulário próprio ou é da mesma notinha da vizinha.
  const info = (g: Palavra[]) => { const ls = linhas(g); return { titulo: ls.some((l) => tipoDoTitulo(l.norm)), tipo: tipoDominante(ls) }; };
  const juntos: Palavra[][] = [];
  for (const g of grupos) {
    const ant = juntos.at(-1);
    if (ant) {
      const a = info(ant), b = info(g);
      if (!b.titulo && (!b.tipo || b.tipo === a.tipo)) { ant.push(...g); continue; }
    }
    juntos.push([...g]);
  }
  return juntos.filter((g) => g.length >= 5);
}

/** Junta as palavras de uma coluna em linhas. Usa as linhas do leitor (que já endireita a foto) e,
 *  quando o valor ficou separado do nome, cola o valor na linha da mesma altura. */
export function linhas(ps: Palavra[]): Linha[] {
  const alt = [...ps].map((p) => p.h).sort((a, b) => a - b)[Math.floor(ps.length / 2)] || 10;
  let grupos: Palavra[][];
  if (ps.every((p) => p.linha)) {
    const m = new Map<string, Palavra[]>();
    for (const p of ps) { const g = m.get(p.linha!); if (g) g.push(p); else m.set(p.linha!, [p]); }
    // Uma "linha" do leitor pode ter palavras em alturas bem diferentes quando cruzava outra notinha: separa.
    grupos = [];
    for (const g of m.values()) grupos.push(...porAltura(g, alt));
  } else grupos = porAltura(ps, alt);
  let ls = grupos.map(paraLinha).sort((a, b) => a.y - b.y);
  // Valor que ficou numa linha só dele: cola na linha da mesma altura que tem nome e não tem valor.
  const soNumero = (l: Linha) => /^(R\$)?[\d\s.,:;=—–-]+$/.test(l.texto.replace(/R\s?\$/g, "R$")) && valores(l.texto).length > 0;
  const usados = new Set<Linha>();
  for (const n of ls.filter(soNumero)) {
    const alvo = ls.filter((l) => !soNumero(l) && !usados.has(l) && l.x < n.x && !valores(l.texto).length && Math.abs(l.y - n.y) < alt * 0.7)
      .sort((a, b) => Math.abs(a.y - n.y) - Math.abs(b.y - n.y))[0];
    if (alvo) { alvo.texto += " " + n.texto; alvo.norm = normal(alvo.texto); usados.add(alvo); usados.add(n); }
  }
  ls = ls.filter((l) => !(usados.has(l) && soNumero(l)));
  return ls;
}
function porAltura(ps: Palavra[], alt: number): Palavra[][] {
  const ordem = [...ps].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const grupos: Palavra[][] = [];
  for (const p of ordem) {
    const cy = p.y + p.h / 2, g = grupos.at(-1);
    const gy = g ? g.reduce((s, q) => s + q.y + q.h / 2, 0) / g.length : -1e9;
    if (g && Math.abs(cy - gy) < alt * 0.6) g.push(p);
    else grupos.push([p]);
  }
  return grupos;
}
function paraLinha(g: Palavra[]): Linha {
  const s = [...g].sort((a, b) => a.x - b.x);
  const texto = s.map((p) => p.t).join(" ");
  return { texto, norm: normal(texto), y: s.reduce((t, p) => t + p.y + p.h / 2, 0) / s.length, x: s[0].x };
}

// ───────────── 2. Números ─────────────

/** Valores em dinheiro de uma linha, da esquerda para a direita (ex.: "1.588,40", "594.97", "R$ 93,30"). */
export function valores(texto: string): number[] {
  const t = texto.replace(/(\d)\s+([.,])\s*(\d)/g, "$1$2$3").replace(/(\d[.,])\s+(\d{2})\b/g, "$1$2");
  const r: number[] = [];
  for (const m of t.matchAll(/(?<![\d.,])-?(?:\d{1,3}(?:\.\d{3})+|\d+)[.,]\d{2}(?![\d.,])/g)) {
    let s = m[0];
    const dec = s.slice(-3);
    s = s.slice(0, -3).replace(/[.,]/g, "") + "." + dec.slice(1);
    const v = Number(s);
    if (Number.isFinite(v)) r.push(Math.abs(v));
  }
  return r;
}
const ultimo = (texto: string) => valores(texto).at(-1) ?? null;
/** Número sem vírgula no fim da linha (o leitor às vezes perde a vírgula: "242487" = 2.424,87). */
const semVirgula = (texto: string) => {
  // Só o ponto de milhar é juntado: "1.588" vira 1588, mas "001 951" (quantidade e valor) continua separado.
  const m = /(?<!\d)(\d{3,6})\s*\]?\s*$/.exec(texto.replace(/\.(?=\d{3}\b)/g, ""));
  return m ? Number(m[1]) / 100 : null;
};

/** O valor que mais aparece entre os candidatos (cada notinha repete os totais em mais de um lugar). */
function maisVotado(cands: number[]): { valor: number; votos: number; total: number } | null {
  if (!cands.length) return null;
  const c = new Map<number, number>();
  for (const v of cands) c.set(r2(v), (c.get(r2(v)) ?? 0) + 1);
  const [valor, votos] = [...c.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return { valor, votos, total: cands.length };
}

// ───────────── 3. Cada notinha ─────────────

const NOME: Record<Tipo, string> = { fita: "Fita do sistema", cielo: "Cielo", pix: "Pix Cielo", itau: "Máquina do Itaú" };

function tipoDoTitulo(n: string): Tipo | null {
  if (/COMPLETO DE SESS|RELATORIO COMPLETO/.test(n)) return "fita";
  if (/TIPO DE PAGAMENTO/.test(n)) return "cielo";
  if (/RESUMIDO P[I1L]X|^P[I1L]X$/.test(n)) return "pix";
  if (/LARANJ|N\.?\s?ESTAB|LOJA DIA|IMPRESSAO: ?\d/.test(n)) return "itau";
  return null;
}

/** Divide as linhas de uma coluna nas notinhas que estão nela (uma embaixo da outra). */
function notinhasDaColuna(ls: Linha[]): { tipo: Tipo; ls: Linha[] }[] {
  const r: { tipo: Tipo; ls: Linha[] }[] = [];
  const antes: Linha[] = [];
  for (const l of ls) {
    const t = tipoDoTitulo(l.norm);
    if (t && r.at(-1)?.tipo !== t) r.push({ tipo: t, ls: [] });
    (r.at(-1)?.ls ?? antes).push(l);
  }
  if (!r.length) { const t = tipoDominante(ls); return t ? [{ tipo: t, ls }] : []; }
  r[0].ls.unshift(...antes);
  return r;
}

type Saida = { campos: Record<string, CampoLido>; avisos: string[] };

function lerFita(ls: Linha[]) {
  const cand: Record<string, number[]> = { total: [], dinheiro: [], debito: [], credito: [], pix: [], convenio: [], suprimento: [], sangria: [] };
  for (const l of ls) {
    const n = l.norm, vs = valores(l.texto);
    if (!vs.length) continue;
    if (/TOTAL DA SESS|TOTAL VENDIDO|VALOR EM CAIXA/.test(n) || /^TOTAL\b(?! ITENS| TROCADO)/.test(n)) cand.total.push(vs.at(-1)!);
    else if (/^DINHEIRO/.test(n)) cand.dinheiro.push(Math.max(...vs));
    else if (/^DEBITO/.test(n)) cand.debito.push(Math.max(...vs));
    else if (/^CREDITO(?! ?S\b)/.test(n) && !/GERADO|CONSUMIDO/.test(n)) cand.credito.push(Math.max(...vs));
    else if (/^P[I1L]X/.test(n)) cand.pix.push(Math.max(...vs));
    else if (/^CONVENIO/.test(n)) cand.convenio.push(Math.max(...vs));
    else if (/^SUPRIMENTO/.test(n)) cand.suprimento.push(vs.at(-1)!);
    else if (/^SANGRIA/.test(n)) cand.sangria.push(vs.at(-1)!);
  }
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  const escolha = (k: string) => maisVotado(cand[k]);
  const formas = { s_dinheiro: escolha("dinheiro"), s_debito: escolha("debito"), s_credito: escolha("credito"), s_pix: escolha("pix"), s_convenio: escolha("convenio") };
  const tot = escolha("total");
  const somaFormas = soma(Object.values(formas).map((f) => f?.valor ?? 0));
  // Total: o mais repetido; se as formas de pagamento somam um dos candidatos, ele ganha.
  let total = tot?.valor ?? null, totalOk = !!tot && tot.votos >= 2;
  if (somaFormas > 0 && cand.total.some((c) => igual(c, somaFormas))) { total = somaFormas; totalOk = true; }
  if (total != null) campos.s_total = { valor: total, estado: totalOk ? "lido" : "confira", nota: totalOk ? undefined : "confira o TOTAL DA SESSÃO" };
  // Formas de pagamento da fita: só entram se a soma bate com o total, ou se a mesma leitura apareceu 2 vezes.
  const fecha = total != null && igual(somaFormas, total);
  for (const [k, f] of Object.entries(formas)) {
    if (!f || (!fecha && f.votos < 2)) continue;
    campos[k] = { valor: f.valor, estado: fecha ? "lido" : "confira" };
  }
  if (total != null && somaFormas > 0 && !fecha) avisos.push(`Fita: li o total da sessão (${br(total)}), mas dinheiro, débito e Pix da fita não fecharam com ele. Deixei esses em branco; não fazem falta para o fechamento.`);
  const sup = escolha("suprimento");
  if (sup) campos.s_suprimento = { valor: sup.valor, estado: sup.votos >= 2 || sup.valor === 0 ? "lido" : "confira" };
  const sang = escolha("sangria");
  return { campos, avisos, sangria: sang ? sang.valor : null };
}

/** Uma seção (crédito, débito, refeição…): soma das bandeiras e linha TOTAL. */
type Secao = { bandeiras: number[]; totais: number[]; semVirgula: number[] };

/** Valor de uma seção conferindo bandeiras × total. Devolve também a outra possibilidade, se houver. */
function valorDaSecao(s: Secao): { valor: number; ok: boolean; outro?: number } | null {
  const b = soma(s.bandeiras), t = s.totais.length ? soma(s.totais) : null;
  if (t != null && s.bandeiras.length && igual(b, t)) return { valor: t, ok: true };
  if (t != null && s.bandeiras.length) return { valor: t, ok: false, outro: b };
  if (t != null) return { valor: t, ok: s.totais.length > 0 && false };
  if (s.bandeiras.length) return { valor: b, ok: s.bandeiras.length === 1 };
  return null;
}

const NOME_CIELO: Record<string, string> = { c_credito: "crédito", c_debito: "débito", c_refeicao: "refeição", c_alimentacao: "alimentação", c_voucher: "voucher" };

function lerCielo(ls: Linha[]): Saida {
  const secs: Record<string, Secao> = {};
  let atual: string | null = null;
  const candTotal: number[] = [];
  const nova = (k: string) => (secs[k] ??= { bandeiras: [], totais: [], semVirgula: [] });
  for (const l of ls) {
    const n = l.norm;
    if (/TOTAL VENDAS/.test(n)) { candTotal.push(...valores(l.texto)); const sv = semVirgula(l.texto); if (sv != null) candTotal.push(sv); continue; }
    if (/^CREDITO/.test(n)) { atual = "c_credito"; nova(atual); continue; }
    if (/^DEBITO/.test(n)) { atual = "c_debito"; nova(atual); continue; }
    if (/^REFEIC/.test(n)) { atual = "c_refeicao"; nova(atual); continue; }
    if (/^ALIMENTAC/.test(n)) { atual = "c_alimentacao"; nova(atual); continue; }
    if (/^VOUCHER(?!\s*\/)/.test(n) && !/BENEF/.test(n)) { atual = "c_voucher"; nova(atual); continue; }
    if (!atual || /BANDEIRA|QTDE|VALOR$/.test(n)) continue;
    // O leitor às vezes perde a vírgula ("1290" = 12,90): vale só no fim da linha de bandeira ou TOTAL.
    const v = ultimo(l.texto) ?? (/^(TOTAL|[A-Z])/.test(n) ? semVirgula(l.texto) : null);
    if (v == null) continue;
    if (/^TOTAL\b/.test(n)) secs[atual].totais.push(v);
    else if (/[A-Z]{2,}/.test(n)) secs[atual].bandeiras.push(v);
  }
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  const res: Record<string, { valor: number; ok: boolean; outro?: number }> = {};
  for (const [k, s] of Object.entries(secs)) { const v = valorDaSecao(s); if (v) res[k] = v; }
  // TOTAL VENDAS: procura a combinação de leituras (linha TOTAL ou soma das bandeiras de cada tipo) que fecha com ele.
  // Se faltar exatamente um tipo duvidoso, ele é a diferença para o total (marcado para conferir).
  let totalVendas: number | null = null;
  const calculados = new Set<string>();
  const chaves = Object.keys(res), comOutro = chaves.filter((k) => res[k].outro != null);
  const original = Object.fromEntries(chaves.map((k) => [k, { ...res[k] }]));
  const totais = [...new Set(candTotal)].filter((t) => t > 1).sort((a, b) => b - a);
  const valorCom = (mask: number) => (k: string) => { const i = comOutro.indexOf(k); return i >= 0 && mask & (1 << i) ? original[k].outro! : original[k].valor; };
  // 1º: só leituras de verdade (linha TOTAL ou soma das bandeiras de cada tipo) que fecham exato com o TOTAL VENDAS.
  let ambiguo = false;
  for (const t of totais) {
    const achadas = new Set<string>();
    for (let mask = 0; mask < 1 << comOutro.length; mask++) {
      const val = valorCom(mask);
      if (igual(soma(chaves.map(val)), t)) achadas.add(chaves.map((k) => val(k).toFixed(2)).join("|"));
    }
    if (!achadas.size) continue;
    const [uma] = achadas, vals = uma.split("|").map(Number);
    ambiguo = achadas.size > 1;
    chaves.forEach((k, i) => { res[k] = { valor: vals[i], ok: !ambiguo || original[k].ok }; });
    totalVendas = t; break;
  }
  // 2º: se nenhuma fechou e só um tipo ficou sem leitura confiável, ele é a diferença (sempre para conferir).
  if (totalVendas == null) busca: for (const t of totais) {
    for (let mask = 0; mask < 1 << comOutro.length; mask++) {
      const val = valorCom(mask), sm = soma(chaves.map(val));
      const duvidosos = chaves.filter((k) => !original[k].ok && !(comOutro.indexOf(k) >= 0 && mask & (1 << comOutro.indexOf(k))));
      if (duvidosos.length !== 1) continue;
      const k = duvidosos[0], resto = r2(t - (sm - val(k)));
      if (resto > 0 && resto < t) {
        for (const j of chaves) res[j] = { valor: j === k ? resto : val(j), ok: j !== k };
        calculados.add(k); totalVendas = t; break busca;
      }
    }
  }
  if (totalVendas != null) {
    for (const [k, x] of Object.entries(res)) campos[k] = calculados.has(k)
      ? { valor: x.valor, estado: "confira", nota: "não deu para ler; calculei pelo TOTAL VENDAS da Cielo" }
      : { valor: x.valor, estado: x.ok ? "lido" : "confira" };
    campos.c_total = { valor: totalVendas, estado: calculados.size || ambiguo ? "confira" : "lido" };
    for (const k of calculados) avisos.push(`Cielo: não consegui ler o ${NOME_CIELO[k]} com certeza. Pus ${br(res[k].valor)}, que é o que falta para o TOTAL VENDAS (${br(totalVendas)}). Olhe na notinha antes de salvar.`);
    if (ambiguo) avisos.push(`Cielo: mais de uma leitura fecha com o TOTAL VENDAS (${br(totalVendas)}). Confira os valores marcados.`);
  } else {
    // Sem total para conferir: entre bandeiras e linha TOTAL, fica a soma das bandeiras (são várias leituras).
    for (const [k, x] of Object.entries(res)) {
      const v = x.outro != null && (secs[k]?.bandeiras.length ?? 0) >= 2 ? x.outro : x.valor;
      // Sem o TOTAL VENDAS para conferir, nada da Cielo fica como "lido".
      campos[k] = { valor: v, estado: "confira", nota: x.ok ? undefined : "não bateu bandeiras × total" };
    }
    const t = candTotal.length ? Math.max(...candTotal) : null;
    if (t != null && t > 1) campos.c_total = { valor: t, estado: "confira" };
    if (Object.keys(campos).length) avisos.push(`Cielo: os tipos somam ${br(soma(Object.keys(res).map((k) => campos[k].valor)))}${t != null && t > 1 ? ` e o TOTAL VENDAS lido foi ${br(t)}` : " e não consegui ler o TOTAL VENDAS"}. Confira os valores marcados.`);
  }
  return { campos, avisos };
}

function lerPix(ls: Linha[]): Saida {
  for (const l of ls) {
    if (!/^PAGAMENTOS/.test(l.norm)) continue;
    const v = ultimo(l.texto) ?? semVirgula(l.texto);
    if (v == null) continue;
    const qtd = /PAGAMENTOS\D*(\d{1,4})\s/.exec(l.norm)?.[1];
    const campos: Record<string, CampoLido> = { p_valor: { valor: v, estado: "confira", nota: "o Pix não tem total para conferir" } };
    if (qtd) campos.p_qtd = { valor: Number(qtd), estado: "lido" };
    return { campos, avisos: [] };
  }
  return { campos: {}, avisos: ["Pix Cielo: não achei a linha PAGAMENTOS."] };
}

const VALE = /ALELO|ALIMENT|REFEIC|\bVR\b|SODEXO|PLUXEE|TICKET|BENEF|VALE|BEN VISA|GOODCARD|VEROCARD/;
function lerItau(ls: Linha[]): Saida {
  const secs: Record<string, Secao> = {};
  let atual: string | null = null;
  const totaisSoltos: number[] = [], itensSoltos: { nome: string; v: number }[] = [];
  for (const l of ls) {
    const n = l.norm;
    if (/^DEBITO\b/.test(n) && !valores(l.texto).length) { atual = "l_debito"; secs[atual] ??= { bandeiras: [], totais: [], semVirgula: [] }; continue; }
    if (/^CREDITO\b/.test(n) && !valores(l.texto).length) { atual = "l_credito"; secs[atual] ??= { bandeiras: [], totais: [], semVirgula: [] }; continue; }
    if (/^[VY]O[UV]CHER|^VALE|^BENEFICIO/.test(n) && !valores(l.texto).length) { atual = "l_voucher"; secs[atual] ??= { bandeiras: [], totais: [], semVirgula: [] }; continue; }
    const v = ultimo(l.texto);
    if (v == null) continue;
    if (/^(T[O0U]TAL|[A-Z]?OTAL|[;:] ?\d{3}\b|\d{3} R\$)/.test(n)) { totaisSoltos.push(v); if (atual) secs[atual].totais.push(v); atual = null; }
    else if (atual) secs[atual].bandeiras.push(v);
    else if (/R ?\$/.test(l.texto)) itensSoltos.push({ nome: n, v });
  }
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  // Não achou o título da seção (ex.: "VOUCHER" ilegível), mas os itens são todos vales: é a seção de voucher.
  if (!Object.keys(secs).length && itensSoltos.length && itensSoltos.every((i) => VALE.test(i.nome)))
    secs.l_voucher = { bandeiras: itensSoltos.map((i) => i.v), totais: totaisSoltos.slice(0, 1), semVirgula: [] };
  for (const [k, s] of Object.entries(secs)) {
    // O "total" da seção que pegamos pode ser o total geral (a última linha TOTAL). Fica só o primeiro de cada seção.
    const v = valorDaSecao({ ...s, totais: s.totais.slice(0, 1) });
    if (v) campos[k] = { valor: v.valor, estado: v.ok ? "lido" : "confira" };
  }
  const geral = totaisSoltos.at(-1);
  if (geral != null) {
    const sm = soma(Object.values(campos).map((c) => c.valor));
    campos.l_total = { valor: geral, estado: igual(sm, geral) ? "lido" : "confira" };
    if (igual(sm, geral)) for (const c of Object.values(campos)) c.estado = "lido";
    else avisos.push(`Itaú: as seções somam ${br(sm)} e o total é ${br(geral)}. Confira os valores marcados.`);
  }
  return { campos, avisos };
}

const br = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ───────────── 4. Tudo junto ─────────────

export function lerNotinhas(palavras: Palavra[], largura: number): LeituraNotinhas {
  const out: LeituraNotinhas = { campos: {}, achou: [], avisos: [], sangriaFita: null };
  const vistos = new Set<Tipo>();
  for (const col of colunas(palavras, largura)) {
    for (const { tipo, ls } of notinhasDaColuna(linhas(col))) {
      if (vistos.has(tipo)) continue; // a mesma notinha não entra duas vezes
      vistos.add(tipo);
      out.achou.push(NOME[tipo]);
      if (tipo === "fita") { const f = lerFita(ls); Object.assign(out.campos, f.campos); out.avisos.push(...f.avisos); out.sangriaFita = f.sangria; }
      else { const s = tipo === "cielo" ? lerCielo(ls) : tipo === "pix" ? lerPix(ls) : lerItau(ls); Object.assign(out.campos, s.campos); out.avisos.push(...s.avisos); }
    }
  }
  for (const t of ["fita", "cielo", "pix", "itau"] as Tipo[]) if (!vistos.has(t)) out.avisos.push(`Não achei a notinha "${NOME[t]}" na foto. Se ela tinha, digite os valores dela.`);
  return out;
}

// ───────────── 5. O comentário escrito ─────────────

export type TipoSangriaLido = "compra" | "conta_variavel" | "a_receber" | "duvida";
export type ComentarioLido = { contado: number | null; sangrias: { valor: number; descricao: string; tipo: TipoSangriaLido }[]; resto: string; naoEntendi: string[] };

const PALAVRAS: [TipoSangriaLido, RegExp][] = [
  ["a_receber", /\b(PAGA DEPOIS|PAGA AMANHA|FIADO|DEVE|RECEBER|EMPREST)/],
  ["conta_variavel", /\b(GAS|AGUA|LUZ|ENERGIA|RETIRADA|LIMPEZA|MATERIAL|MANUTENC|CONSERTO|MOTOBOY|FRETE|UBER|COMBUSTIVEL|GASOLINA|LANCHE|ALMOCO|DIARIA|VALE)\b/],
  ["compra", /\b(COMPRA|MERCADORIA|FORNECEDOR|CEASA|OVOS?|PAO|PAES|TORTA|BOLO|FRIOS|BEBIDA|GELO|CARVAO|SACOLAO|VERDURA|LEGUME|FRUTA)/],
];
export function tipoDaSangria(descricao: string): TipoSangriaLido {
  const n = normal(descricao);
  for (const [t, re] of PALAVRAS) if (re.test(n)) return t;
  return "duvida";
}

const VALOR = String.raw`R?\$?\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const numBr = (s: string) => {
  const t = s.trim();
  return /,\d{1,2}$/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : /\.\d{1,2}$/.test(t) && !/\.\d{3}/.test(t) ? Number(t) : Number(t.replace(/\./g, ""));
};

/** "dinheiro 650, sangria 50 gás, sangria 30 Andréia, a Irene paga amanhã 22,89" → campos. */
export function lerComentario(texto: string): ComentarioLido {
  const r: ComentarioLido = { contado: null, sangrias: [], resto: "", naoEntendi: [] };
  const resto: string[] = [];
  // Separa por vírgula seguida de espaço, ponto e vírgula, "e" ou quebra de linha (a vírgula do valor, "22,89", fica).
  const partes = texto.split(/\n|;|,\s+(?=\D)|\s+e\s+(?=(?:dinheiro|sangria)\b)/i).map((p) => p.trim()).filter(Boolean);
  for (const p of partes) {
    const n = tirarAcento(p).toLowerCase();
    let m = new RegExp(String.raw`^(?:o\s+)?(?:dinheiro|especie|gaveta)(?:\s+contado)?\s*(?:de|:|=|é|e)?\s*` + VALOR + String.raw`\s*$`, "i").exec(n);
    if (m) { r.contado = r2(numBr(m[1])); continue; }
    m = new RegExp(String.raw`^sangrias?\s*(?:de|:|=)?\s*` + VALOR + String.raw`\s*(?:-|–|para|pra|p\/|de|do|da|:)?\s*(.*)$`, "i").exec(n);
    if (m) {
      const valor = r2(numBr(m[1]));
      const desc = p.slice(p.length - m[2].length).trim();
      if (valor > 0) r.sangrias.push({ valor, descricao: desc, tipo: tipoDaSangria(desc) });
      else r.naoEntendi.push(p);
      continue;
    }
    if (/^(dinheiro|sangria)/.test(n)) { r.naoEntendi.push(p); continue; }
    resto.push(p);
  }
  r.resto = resto.join(", ");
  return r;
}
