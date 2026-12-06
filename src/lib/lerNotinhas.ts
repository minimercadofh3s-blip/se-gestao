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

type Linha = { texto: string; norm: string; y: number; x: number; xc: number };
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
function cortes(ps: Palavra[], largura: number, limiteMin = 2): number[] {
  const N = 200, passo = largura / N, conta = new Array(N).fill(0);
  for (const p of ps) for (let b = Math.floor(p.x / passo); b <= Math.min(N - 1, Math.floor((p.x + p.w) / passo)); b++) conta[b]++;
  const limite = Math.max(limiteMin, Math.round(ps.length * 0.004)); // marca-d'água e sujeira deixam 1 ou 2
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

/** Separa as palavras por notinha. A página é cortada em faixas de cima para baixo e, em cada faixa, as colunas
 *  são achadas pelos vãos vazios; as colunas de faixas vizinhas que se sobrepõem são a mesma notinha. Assim uma
 *  notinha torta (cada uma fica num ângulo no scanner) não invade a vizinha. Depois junta de novo as colunas que
 *  são da mesma notinha (a fita do sistema tem um vão grande entre o nome e o valor). */
export function colunas(ps: Palavra[], largura: number): Palavra[][] {
  const todas = ps.filter((q) => q.t.trim() && q.w > 0 && q.h > 0 && /[A-Za-z0-9]/.test(q.t));
  const boas = todas.filter((p) => p.conf >= 40 && !/^[|\[\]()!:;.,'"“”-]+$/.test(p.t));
  if (!boas.length) return [];
  const topo = Math.min(...boas.map((p) => p.y)), fundo = Math.max(...boas.map((p) => p.y + p.h));
  const FAIXAS = 10, alturaFaixa = (fundo - topo) / FAIXAS + 1;
  const faixaDe = (p: Palavra) => Math.min(FAIXAS - 1, Math.max(0, Math.floor((p.y + p.h / 2 - topo) / alturaFaixa)));
  // Pedaços: [faixa, intervalo de x]. Cada palavra entra no pedaço da sua faixa que contém o seu centro.
  type Pedaco = { faixa: number; x0: number; x1: number; ps: Palavra[]; pai: number };
  const pedacos: Pedaco[] = [];
  for (let f = 0; f < FAIXAS; f++) {
    const daFaixa = boas.filter((p) => faixaDe(p) === f);
    if (!daFaixa.length) continue;
    const cs = cortes(daFaixa, largura, 0); // faixa tem poucas palavras: qualquer palavra conta
    const lim = [0, ...cs, largura];
    for (let i = 0; i + 1 < lim.length; i++) {
      const dentro = daFaixa.filter((p) => { const cx = p.x + p.w / 2; return cx >= lim[i] && cx < lim[i + 1]; });
      if (!dentro.length) continue;
      pedacos.push({ faixa: f, x0: Math.min(...dentro.map((p) => p.x)), x1: Math.max(...dentro.map((p) => p.x + p.w)), ps: [], pai: pedacos.length });
    }
  }
  const raiz = (i: number): number => (pedacos[i].pai === i ? i : (pedacos[i].pai = raiz(pedacos[i].pai)));
  // Liga cada pedaço ao da faixa de cima (ou duas acima) com que mais se sobrepõe.
  for (const [i, pd] of pedacos.entries()) {
    for (const d of [1, 2]) {
      const cima = pedacos.map((q, j) => ({ j, ov: q.faixa === pd.faixa - d ? Math.min(q.x1, pd.x1) - Math.max(q.x0, pd.x0) : -1 })).filter((c) => c.ov > 0).sort((a, b) => b.ov - a.ov)[0];
      if (cima) { pedacos[raiz(i)].pai = raiz(cima.j); break; }
    }
  }
  for (const p of todas) {
    const f = faixaDe(p), cx = p.x + p.w / 2;
    const alvo = pedacos.filter((q) => q.faixa === f).sort((a, b) => (cx >= b.x0 && cx <= b.x1 ? 1 : 0) - (cx >= a.x0 && cx <= a.x1 ? 1 : 0) || Math.min(Math.abs(cx - a.x0), Math.abs(cx - a.x1)) - Math.min(Math.abs(cx - b.x0), Math.abs(cx - b.x1)))[0];
    if (alvo) alvo.ps.push(p);
  }
  const porRaiz = new Map<number, Palavra[]>();
  for (const [i, pd] of pedacos.entries()) { const r = raiz(i); porRaiz.set(r, [...(porRaiz.get(r) ?? []), ...pd.ps]); }
  const grupos = [...porRaiz.values()].filter((g) => g.length >= 3)
    .map((g) => ({ g, x: g.reduce((t, p) => t + p.x + p.w / 2, 0) / g.length })).sort((a, b) => a.x - b.x).map((c) => c.g);
  // Junta à esquerda o grupo sem título que não tem vocabulário próprio ou é da mesma notinha do vizinho.
  const info = (g: Palavra[]) => { const ls = linhas(g); return { titulo: ls.some((l) => tipoDoTitulo(l.norm)), tipo: tipoDominante(ls) }; };
  const juntos: Palavra[][] = [];
  for (const g of grupos) {
    const ant = juntos.at(-1);
    if (ant) {
      const a = info(ant), b = info(g);
      // Sem título, sem vocabulário próprio ou da mesma notinha: vai para a esquerda. E o contrário: o da esquerda
      // sem título, da mesma notinha que este (ex.: nomes da fita de um lado, título e valores do outro).
      if ((!b.titulo && (!b.tipo || b.tipo === a.tipo)) || (!a.titulo && b.titulo && (!a.tipo || a.tipo === b.tipo))) { ant.push(...g); continue; }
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
  // Inclinação do papel: nas linhas com palavras longe uma da outra, quanto o y muda por x.
  const incl = grupos.map((g) => [...g].sort((a, b) => a.x - b.x)).filter((g) => g.length >= 2 && g.at(-1)!.x - g[0].x > alt * 6)
    .map((g) => (g.at(-1)!.y + g.at(-1)!.h / 2 - (g[0].y + g[0].h / 2)) / (g.at(-1)!.x + g.at(-1)!.w / 2 - (g[0].x + g[0].w / 2))).sort((a, b) => a - b);
  const inclinacao = incl.length >= 3 ? incl[Math.floor(incl.length / 2)] : 0;
  // Valor que ficou numa linha só dele: cola na linha da mesma altura (pela inclinação) que tem nome e não tem valor.
  const limpo = (t: string) => t.replace(/R\s?\$/g, "R$").replace(/[|\]]/g, " ").trim();
  const soNumero = (l: Linha) => /^(R\$)?[\d\s.,:;=—–-]+$/.test(limpo(l.texto)) && (valores(l.texto).length > 0 || /^\d{3,6}$/.test(limpo(l.texto)));
  const usados = new Set<Linha>();
  const dy = (l: Linha, n: Linha) => Math.abs(n.y + inclinacao * (l.xc - n.xc) - l.y);
  for (const n of ls.filter(soNumero)) {
    const alvo = ls.filter((l) => !soNumero(l) && !usados.has(l) && l.x < n.x && !valores(l.texto).length && dy(l, n) < alt * 0.7)
      .sort((a, b) => dy(a, n) - dy(b, n))[0];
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
  return { texto, norm: normal(texto), y: s.reduce((t, p) => t + p.y + p.h / 2, 0) / s.length, x: s[0].x, xc: s.reduce((t, p) => t + p.x + p.w / 2, 0) / s.length };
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
  const m = /(?<!\d)(\d{3,6})[\s|.\]:;!]*$/.exec(texto.replace(/\.(?=\d{3}\b)/g, ""));
  return m ? Number(m[1]) / 100 : null;
};

/** O valor que mais aparece entre os candidatos (cada notinha repete os totais em mais de um lugar). */
/** Dois valores iguais a menos de um dígito (o leitor trocou um número só: 5.113,94 × 5.413,94). */
function umDigito(a: number, b: number) {
  const x = a.toFixed(2), y = b.toFixed(2);
  return x.length === y.length && [...x].filter((c, i) => c !== y[i]).length === 1;
}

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
  if (/LARAN[JG]|N\.?\s?ESTAB|LOJA DIA|IMPRESSAO: ?\d/.test(n)) return "itau";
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
  // O que veio antes do primeiro título pode ser outra notinha cujo título não foi lido (ex.: "RESUMIDO PIX" sem o "PIX").
  const tipoAntes = antes.length >= 3 ? tipoDominante(antes) : null;
  if (tipoAntes && tipoAntes !== r[0].tipo) r.unshift({ tipo: tipoAntes, ls: antes });
  else r[0].ls.unshift(...antes);
  return r;
}

type Saida = { campos: Record<string, CampoLido>; avisos: string[] };

function lerFita(ls: Linha[]) {
  const cand: Record<string, number[]> = { total: [], dinheiro: [], debito: [], credito: [], pix: [], convenio: [], suprimento: [], sangria: [] };
  for (const l of ls) {
    const n = l.norm, vs = valores(l.texto);
    if (!vs.length) continue;
    // O total aparece várias vezes na fita (Total da sessão, Total vendido, Valor em caixa, SubTotal, Total): todas votam.
    if (/T[O0]TAL DA SESS|T[O0]TAL VEND|VAL[O0]R EM CA|^SUB ?T[O0]T/.test(n) || /^T[O0U]T[AE][L1I!]?\b(?! ITENS| TROCADO| ITEN)/.test(n)) cand.total.push(vs.at(-1)!);
    // Número sozinho na linha (coluna de valores separada do nome pela sombra): também vota, se for grande.
    else if (/^[\d\s.,:;]+$/.test(l.texto.trim()) && vs.length === 1 && vs[0] >= 100) cand.total.push(vs[0]);
    else if (/^DIN?H?E?IRO/.test(n)) cand.dinheiro.push(Math.max(...vs));
    else if (/^DEBITO/.test(n)) cand.debito.push(Math.max(...vs));
    else if (/^CREDITO(?! ?S\b)/.test(n) && !/GERADO|CONSUMIDO/.test(n)) cand.credito.push(Math.max(...vs));
    else if (/^P[I1L]X/.test(n)) cand.pix.push(Math.max(...vs));
    // Convênio: na tabela FECHAMENTO CAIXA o valor sai duas vezes ("em caixa" e "fechado"); as duas contam.
    else if (/^CONVEN[IT1L]O/.test(n)) { const m = Math.max(...vs); cand.convenio.push(...vs.filter((v) => igual(v, m))); }
    else if (/^SUPRIMENTO/.test(n)) cand.suprimento.push(vs.at(-1)!);
    else if (/^SANGRIA/.test(n)) cand.sangria.push(vs.at(-1)!);
  }
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  const escolha = (k: string) => maisVotado(cand[k]);
  // Segunda fonte: a tabela "FECHAMENTO CAIXA" repete os valores na mesma ordem de "Forma Pag." (coluna "Em Caixa").
  // Serve quando a sombra apagou os valores de cima; só vale se a soma der o total da sessão (conferido abaixo).
  const ordem: string[] = [], linhasTabela: number[] = [];
  let parte: "" | "formas" | "tabela" = "";
  for (const l of ls) {
    const n = l.norm;
    if (/^FORMA PA/.test(n)) { parte = "formas"; continue; }
    if (/FECHADO|DIFEREN[CÇ]A$|EM CAIXA/.test(n) && parte !== "tabela") { parte = "tabela"; continue; }
    if (/TOTAL VENDIDO|TOTAL DA SESS/.test(n)) { if (parte === "tabela") break; parte = parte === "formas" ? "" : parte; continue; }
    if (parte === "formas") {
      const f = /^DINHEIRO/.test(n) ? "dinheiro" : /^DEBITO/.test(n) ? "debito" : /^CREDITO/.test(n) ? "credito" : /^CONVEN/.test(n) ? "convenio" : /^P[I1L]X/.test(n) ? "pix" : null;
      if (f && !ordem.includes(f)) ordem.push(f);
    } else if (parte === "tabela") {
      const vs = valores(l.texto);
      if (vs.length) linhasTabela.push(Math.max(...vs));
    }
  }
  const tabela: Record<string, number> = ordem.length >= 2 && ordem.length === linhasTabela.length
    ? Object.fromEntries(ordem.map((f, i) => [f, linhasTabela[i]])) : {};
  const formas = { s_dinheiro: escolha("dinheiro"), s_debito: escolha("debito"), s_credito: escolha("credito"), s_pix: escolha("pix"), s_convenio: escolha("convenio") };
  const somaTab = soma(Object.values(tabela)), lidosNaFita = [...cand.total];
  if (somaTab > 0) cand.total.push(somaTab);
  const tot = escolha("total");
  const somaFormas = soma(Object.values(formas).map((f) => f?.valor ?? 0));
  // Total: o mais repetido; se as formas de pagamento somam um dos candidatos, ele ganha.
  const segundo = tot ? Math.max(0, ...[...new Set(cand.total.map(r2))].filter((x) => x !== tot.valor).map((x) => cand.total.filter((y) => igual(y, x)).length)) : 0;
  let total = tot?.valor ?? null, totalOk = !!tot && tot.votos >= 2 && tot.votos > segundo;
  if (somaFormas > 0 && cand.total.some((c) => igual(c, somaFormas))) { total = somaFormas; totalOk = true; }
  // Fita apagada: nenhuma linha de total saiu certa, mas a soma das formas de pagamento difere de um total lido
  // em um dígito só (ex.: 5.113,94 lido como 5.413,94). As formas, lidas uma a uma, ganham.
  let pelaSoma = false;
  const formasLidas = Object.values(formas).filter(Boolean).length;
  if (!totalOk && formasLidas >= 3 && lidosNaFita.some((c) => umDigito(c, somaFormas))) { total = somaFormas; pelaSoma = true; }
  if (total != null) campos.s_total = { valor: total, estado: totalOk ? "lido" : "confira", nota: pelaSoma ? "a fita saiu apagada: conferi pela soma de dinheiro, débito, convênio e Pix" : totalOk ? undefined : "confira o TOTAL DA SESSÃO" };
  // Formas de pagamento da fita: só entram se a soma bate com o total, ou se a mesma leitura apareceu 2 vezes.
  let fecha = total != null && igual(somaFormas, total);
  const somaTabela = soma(Object.values(tabela));
  if (!fecha && Object.keys(tabela).length && lidosNaFita.some((c) => igual(c, somaTabela))) {
    for (const f of ["dinheiro", "debito", "credito", "pix", "convenio"]) {
      const k = "s_" + f as keyof typeof formas;
      formas[k] = tabela[f] != null ? { valor: tabela[f], votos: 2, total: 2 } : null;
    }
    total = somaTabela; fecha = true;
    campos.s_total = { valor: total, estado: "lido" };
  }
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

const NOME_CIELO: Record<string, string> = { c_credito: "crédito", c_debito: "débito", c_refeicao: "refeição", c_alimentacao: "alimentação", c_voucher: "voucher" };

function lerCielo(ls: Linha[]): Saida {
  // Lê só a linha TOTAL de cada tipo (crédito, débito, refeição, alimentação, voucher). As bandeiras não entram.
  const totais: Record<string, number | null> = {}, unicas: Record<string, number[]> = {};
  let atual: string | null = null;
  const candTotal: number[] = [];
  for (const l of ls) {
    const n = l.norm;
    if (/TOTAL VENDAS|^VENDAS \d{3,4}\b/.test(n)) {
      candTotal.push(...valores(l.texto));
      const sv = semVirgula(l.texto); if (sv != null) candTotal.push(sv);
      // Número partido pelo leitor: "0151 3 55835]" = 3.558,35 (o 1º dígito ficou separado).
      const partido = /\s(\d{1,2})\s(\d{3,5})[\s|.\]:;!]*$/.exec(l.texto);
      if (partido && (partido[1] + partido[2]).length <= 7) candTotal.push(Number(partido[1] + partido[2]) / 100);
      atual = null; continue;
    }
    if (/^CREDITO/.test(n)) { atual = "c_credito"; totais[atual] ??= null; continue; }
    if (/^DEBITO/.test(n)) { atual = "c_debito"; totais[atual] ??= null; continue; }
    if (/^REFEIC/.test(n)) { atual = "c_refeicao"; totais[atual] ??= null; continue; }
    if (/^ALIMENTAC/.test(n)) { atual = "c_alimentacao"; totais[atual] ??= null; continue; }
    if (/^VOUCHER(?!\s*\/)/.test(n) && !/BENEF/.test(n)) { atual = "c_voucher"; totais[atual] ??= null; continue; }
    if (!atual || totais[atual] != null) continue;
    if (!/^T[O0U]TAL\b/.test(n)) {
      // Tipo com uma bandeira só às vezes não imprime a linha TOTAL: a linha única é o total (nada é somado).
      if (/[A-Z]{2,}/.test(n) && !/BANDEIRA|QTDE|VALOR$|A VISTA|PARCELADO/.test(n)) (unicas[atual] ??= []).push(ultimo(l.texto) ?? semVirgula(l.texto) ?? NaN);
      continue;
    }
    // "TOTAL 106 2.207,98": o valor é o último número (o leitor às vezes perde a vírgula: "220798").
    totais[atual] = ultimo(l.texto) ?? semVirgula(l.texto);
  }
  for (const k of Object.keys(totais)) if (totais[k] == null && unicas[k]?.length === 1 && Number.isFinite(unicas[k][0])) totais[k] = unicas[k][0];
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  const lidos = Object.entries(totais).filter((e): e is [string, number] => e[1] != null);
  const faltam = Object.keys(totais).filter((k) => totais[k] == null);
  const sm = r2(soma(lidos.map(([, v]) => v)));
  const cands = [...new Set(candTotal)].filter((t) => t > 1);
  // Conferência: a soma dos TOTAIS tem que dar o TOTAL VENDAS impresso no fim da notinha.
  const fecha = !faltam.length && cands.find((t) => igual(t, sm));
  for (const [k, v] of lidos) campos[k] = { valor: v, estado: fecha ? "lido" : "confira" };
  if (fecha) campos.c_total = { valor: fecha, estado: "lido" };
  else if (lidos.length || cands.length) {
    const t = cands.length ? Math.max(...cands) : null;
    if (t != null) campos.c_total = { valor: t, estado: "confira" };
    avisos.push(`Cielo: ${faltam.length ? `não consegui ler o TOTAL de ${faltam.map((k) => NOME_CIELO[k]).join(", ")}. ` : ""}Os totais que li somam ${br(sm)}${t != null ? ` e o TOTAL VENDAS é ${br(t)}${faltam.length ? "" : ` (diferença de ${br(Math.abs(r2(t - sm)))})`}` : ", mas não consegui ler o TOTAL VENDAS"}. Olhe na notinha e corrija os valores marcados antes de salvar.`);
  }
  return { campos, avisos };
}

function lerPix(ls: Linha[]): Saida {
  // "404 24": o leitor trocou a vírgula por espaço.
  const valorPix = (t: string) => {
    const espaco = /(?:^|\s)(\d{1,3}(?:\.\d{3})*) (\d{2})[\s|.]*$/.exec(t);
    return ultimo(t) ?? (espaco ? Number(espaco[1].replace(/\./g, "") + "." + espaco[2]) : null);
  };
  for (const [i, l] of ls.entries()) {
    if (!/^PAGAMENTOS/.test(l.norm)) continue;
    // O valor pode ter caído na linha de baixo ("PAGAMENTOS 29" / "404,24").
    const prox = ls[i + 1] && /^[\d\s.,R$|]+$/.test(ls[i + 1].texto.trim()) ? valorPix(ls[i + 1].texto) : null;
    const v = valorPix(l.texto) ?? prox ?? semVirgula(l.texto);
    if (v == null) continue;
    const qtd = /PAGAMENTOS\D*(\d{1,4})(?:\s|$)/.exec(l.norm)?.[1];
    const campos: Record<string, CampoLido> = { p_valor: { valor: v, estado: "confira", nota: "o Pix não tem total para conferir" } };
    if (qtd) campos.p_qtd = { valor: Number(qtd), estado: "lido" };
    return { campos, avisos: [] };
  }
  return { campos: {}, avisos: ["Pix Cielo: não achei a linha PAGAMENTOS."] };
}

const VALE = /ALELO|ALIMENT|REFEIC|\bVR\b|SODEXO|PLUXEE|TICKET|BENEF|VALE|BEN VISA|GOODCARD|VEROCARD/;
function lerItau(ls: Linha[]): Saida {
  // Lê só as linhas TOTAL: a primeira depois de cada título (DÉBITO, CRÉDITO, VOUCHER) e a última, que é o total geral.
  const totais: Record<string, number | null> = {};
  const todos: number[] = [];
  let atual: string | null = null, pendente = false, temVale = false;
  const ehTotal = (n: string) => /^(T[O0U]TAL|[A-Z]?OTAL|[A-Z]{2,4}AL ?:|[;:] ?\d{3}\b|\d{3} R\$)/.test(n);
  const guarda = (v: number) => { todos.push(v); if (atual) { totais[atual] ??= v; atual = null; } };
  for (const l of ls) {
    const n = l.norm, v = ultimo(l.texto);
    if (!valores(l.texto).length) {
      if (/^DEBITO\b/.test(n)) { atual = "l_debito"; pendente = false; continue; }
      if (/^CREDITO\b/.test(n)) { atual = "l_credito"; pendente = false; continue; }
      if (/^[VY][O0][UVL]C?H?ER|^VALE|^BENEFICIO/.test(n)) { atual = "l_voucher"; pendente = false; continue; }
    }
    if (VALE.test(n)) temVale = true;
    if (ehTotal(n)) { if (v != null) guarda(v); else pendente = true; continue; }
    // "TOTAL: 005" numa linha e "R$ 229,40" na de baixo.
    if (pendente && v != null && /^(R ?\$ ?)?[\d.,\s]+$/.test(l.texto.trim())) { guarda(v); pendente = false; continue; }
    pendente = false;
  }
  // Título da seção ilegível, mas os itens são vales: é o total do voucher.
  if (!Object.keys(totais).length && todos.length && temVale) totais.l_voucher = todos[0];
  const campos: Record<string, CampoLido> = {}, avisos: string[] = [];
  const geral = todos.at(-1);
  const sm = r2(soma(Object.values(totais).map((x) => x ?? 0)));
  // Conferido só com duas linhas de total diferentes (a da seção e a final); uma linha só não confere nada.
  const fecha = geral != null && todos.length >= 2 && igual(sm, geral);
  for (const [k, x] of Object.entries(totais)) if (x != null) campos[k] = { valor: x, estado: fecha ? "lido" : "confira" };
  if (geral != null) {
    campos.l_total = { valor: geral, estado: fecha ? "lido" : "confira" };
    if (!fecha && todos.length < 2) avisos.push(`Itaú: só consegui ler uma linha de TOTAL (${br(geral)}). Olhe na notinha e confira antes de salvar.`);
    else if (!fecha) avisos.push(`Itaú: os totais que li somam ${br(sm)} e o TOTAL geral é ${br(geral)}. Olhe na notinha e corrija os valores marcados antes de salvar.`);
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
    // Também ao contrário: "890,00 dinheiro", "R$ 890 em dinheiro", "890 na gaveta".
    m ??= new RegExp(String.raw`^` + VALOR + String.raw`\s*(?:de|em|no|na)?\s*(?:dinheiro|especie|gaveta)(?:\s+contado)?\s*$`, "i").exec(n);
    if (m) { r.contado = r2(numBr(m[1])); continue; }
    // "50 sangria gás", "50,00 de sangria para a Andréia"
    const inv = new RegExp(String.raw`^` + VALOR + String.raw`\s*(?:de\s+)?sangrias?\s*(?:-|–|para|pra|p\/|de|do|da|:)?\s*(.*)$`, "i").exec(n);
    if (inv) {
      const valor = r2(numBr(inv[1])), desc = p.slice(p.length - inv[2].length).trim();
      if (valor > 0) { r.sangrias.push({ valor, descricao: desc, tipo: tipoDaSangria(desc) }); continue; }
    }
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
