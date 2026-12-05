// Leitura de holerites em PDF (gratuita, sem IA): transforma o PDF em linhas e separa os valores por funcionário.
// Funciona com PDF "de texto" (gerado pelo sistema do contador). PDF escaneado (foto) não tem texto para ler.

export type Pedaco = { x: number; texto: string };
export type Linha = { pagina: number; y: number; pedacos: Pedaco[]; texto: string };

export type ValoresFolha = {
  salario: number; horasExtras: number; domingos: number; beneficio: number; outrosProventos: number;
  inss: number; irrf: number; faltas: number; descontoMercado: number; outrosDescontos: number; liquido: number; fgts: number;
};
export const CAMPOS: [keyof ValoresFolha, string][] = [
  ["salario", "Salário"], ["horasExtras", "Horas extras + DSR"], ["domingos", "Domingos (VR)"], ["beneficio", "Benefício (cesta)"],
  ["outrosProventos", "Outros ganhos"], ["inss", "INSS (desconto)"], ["irrf", "IR (desconto)"], ["faltas", "Faltas e atrasos"], ["descontoMercado", "Desconto mercado"], ["outrosDescontos", "Outros descontos"],
  ["liquido", "Líquido pago"], ["fgts", "FGTS (loja)"],
];
export const vazio = (): ValoresFolha => ({ salario: 0, horasExtras: 0, domingos: 0, beneficio: 0, outrosProventos: 0, inss: 0, irrf: 0, faltas: 0, descontoMercado: 0, outrosDescontos: 0, liquido: 0, fgts: 0 });

/** Bases de cálculo que aparecem no rodapé do holerite (só para conferência). */
export type Bases = { salarioBase: number | null; inss: number | null; fgts: number | null; irrf: number | null; vencimentos: number | null; descontos: number | null };
export type Lido = { nome: string; achou: boolean; valores: ValoresFolha; avisos: string[]; bases?: Bases };

export const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const DINHEIRO = /^-?\d{1,3}(?:\.\d{3})*,\d{2}-?$/;
const paraNumero = (t: string) => {
  const neg = t.startsWith("-") || t.endsWith("-");
  const n = Number(t.replace(/-/g, "").replace(/\./g, "").replace(",", "."));
  return neg ? -n : n;
};
const dinheiros = (l: Linha) => l.pedacos.filter((p) => DINHEIRO.test(p.texto.trim())).map((p) => ({ x: p.x, v: paraNumero(p.texto.trim()) }));
/** Texto sem acentos e sem pontos ("F.G.T.S do Mês" vira "FGTS DO MES"). */
const limpo = (s: string) =>
  normal(s.replace(/\.(?=\S)/g, "").replace(/\./g, " "))
    .replace(/(?:\b[A-Z] ){3,}[A-Z]\b/g, (m) => m.replace(/ /g, "")); // "L I Q U I D O" vira "LIQUIDO"
const rotulo = (l: Linha) => limpo(l.pedacos.filter((p) => !DINHEIRO.test(p.texto.trim())).map((p) => p.texto).join(" "));

/** Agrupa os pedaços de texto do PDF em linhas (mesma altura), da esquerda para a direita. */
export function montarLinhas(itens: { pagina: number; x: number; y: number; texto: string }[]): Linha[] {
  const ordenados = [...itens].filter((i) => i.texto.trim()).sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x);
  const linhas: Linha[] = [];
  let ultimoY = 0;
  for (const i of ordenados) {
    const ult = linhas[linhas.length - 1];
    // mesma linha se estiver a até 5 pontos do último pedaço (descrição e valor às vezes ficam um pouco desalinhados)
    if (ult && ult.pagina === i.pagina && Math.abs(ultimoY - i.y) <= 5) ult.pedacos.push({ x: i.x, texto: i.texto.trim() });
    else linhas.push({ pagina: i.pagina, y: i.y, pedacos: [{ x: i.x, texto: i.texto.trim() }], texto: "" });
    ultimoY = i.y;
  }
  for (const l of linhas) {
    l.pedacos.sort((a, b) => a.x - b.x);
    // separa "1.837,00" que vierem grudados a outro texto
    l.pedacos = l.pedacos.flatMap((p) => p.texto.split(/\s{2,}/).map((t, k) => ({ x: p.x + k * 0.01, texto: t })));
    l.texto = l.pedacos.map((p) => p.texto).join(" ");
  }
  return linhas;
}

/** Valor que está na mesma linha do rótulo, ou logo abaixo dele (na mesma coluna). */
function valorDoRotulo(linhas: Linha[], i: number, re: RegExp): number | null {
  const l = linhas[i];
  const alvo = l.pedacos.find((p) => re.test(limpo(p.texto)));
  if (!alvo) return null;
  const aDireita = dinheiros(l).filter((d) => d.x > alvo.x);
  if (aDireita.length) return aDireita[0].v;
  for (const prox of [linhas[i + 1], linhas[i + 2]]) {
    if (!prox || prox.pagina !== l.pagina) return null;
    const abaixo = dinheiros(prox).sort((a, b) => Math.abs(a.x - alvo.x) - Math.abs(b.x - alvo.x));
    if (abaixo.length && Math.abs(abaixo[0].x - alvo.x) < 60) return abaixo[0].v;
  }
  return null;
}

const casaNome = (linha: string, nome: string) => {
  const t = normal(nome).split(" ").filter((p) => p.length > 2);
  return t.length > 0 && t.every((p) => new RegExp("\\b" + p + "\\b").test(linha));
};

/** Separa os holerites por funcionário (pelos nomes da equipe) e lê as verbas de cada um. */
export function lerHolerites(linhas: Linha[], nomes: string[]): Lido[] {
  // onde começa o holerite de cada pessoa
  const inicios: { i: number; nome: string }[] = [];
  linhas.forEach((l, i) => {
    const n = normal(l.texto);
    const nome = nomes.find((x) => casaNome(n, x));
    if (nome && inicios[inicios.length - 1]?.nome !== nome) inicios.push({ i, nome });
  });
  return nomes.map((nome) => {
    const k = inicios.findIndex((x) => x.nome === nome);
    if (k < 0) return { nome, achou: false, valores: vazio(), avisos: ["Não achei este nome nos PDFs."] };
    const fim = inicios[k + 1]?.i ?? linhas.length;
    return { nome, achou: true, ...lerUm(linhas.slice(inicios[k].i, fim)) };
  });
}

/** Holerite de UMA pessoa (enviado na linha dela). Se o nome não aparecer no PDF, lê o arquivo todo e avisa. */
export function lerHoleriteDe(linhas: Linha[], nome: string): Lido {
  let ini = linhas.findIndex((l) => casaNome(normal(l.texto), nome));
  const primeiro = normal(nome).split(" ")[0];
  const casa = ini >= 0 ? (t: string) => casaNome(t, nome) : (t: string) => new RegExp("\\b" + primeiro + "\\b").test(t);
  if (ini < 0) ini = linhas.findIndex((l) => casa(normal(l.texto)));
  const semNome = ini < 0;
  if (semNome) ini = 0;
  // para no próximo holerite de outra pessoa (linha com "EMPREGADO"/"FUNCIONARIO" que não é desta pessoa)
  let fim = linhas.length;
  for (let i = ini + 1; i < linhas.length; i++) {
    const t = normal(linhas[i].texto);
    if (!semNome && /EMPREGADO|FUNCIONARIO|COLABORADOR/.test(t) && !casa(t) && /[A-Z]{3,} [A-Z]{3,}/.test(t.replace(/EMPREGADO|FUNCIONARIO|COLABORADOR|NOME|:/g, ""))) { fim = i; break; }
  }
  // holerite impresso em 2 vias (empresa e funcionário): lê só a primeira
  let viuLiquido = false;
  for (let i = ini + 1; i < fim; i++) {
    const t = normal(linhas[i].texto);
    if (/LIQUIDO/.test(limpo(t))) viuLiquido = true;
    else if (viuLiquido && (semNome ? linhas[i].texto === linhas[ini].texto : casa(t))) { fim = i; break; }
  }
  const r = lerUm(linhas.slice(ini, fim));
  return { nome, achou: true, ...r, avisos: semNome ? ["Não achei o nome no PDF: confira se é o holerite certo.", ...r.avisos] : r.avisos };
}

function lerUm(linhas: Linha[]): { valores: ValoresFolha; avisos: string[]; bases: Bases } {
  const v = vazio();
  const avisos: string[] = [];
  let xVenc: number | null = null, xDesc: number | null = null;
  let totVenc: number | null = null, totDesc: number | null = null, baseFgts: number | null = null;
  let salBase: number | null = null, baseInss: number | null = null, baseIrrf: number | null = null;
  let achouFgts = false, fimVerbas = false;
  const temCabecalho = linhas.some((l) => /VENCIMENTOS|PROVENTOS/.test(rotulo(l)) && /DESCONTOS/.test(rotulo(l)));
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const r = rotulo(l);
    const ds = dinheiros(l);
    // cabeçalho das colunas
    if (xVenc == null && /VENCIMENTOS|PROVENTOS/.test(r) && /DESCONTOS/.test(r)) {
      const pv = l.pedacos.find((p) => /VENCIMENTOS|PROVENTOS/.test(normal(p.texto)));
      const pd = l.pedacos.find((p) => /DESCONTOS/.test(normal(p.texto)));
      if (pv && pd && pd.x > pv.x) { xVenc = pv.x; xDesc = pd.x; }
      if (!ds.length) continue;
    }
    if (/TOTAL (DE |DOS )?(VENCIMENTOS|PROVENTOS)/.test(r)) totVenc ??= valorDoRotulo(linhas, i, /VENCIMENTOS|PROVENTOS/);
    if (/TOTAL (DE |DOS )?DESCONTOS/.test(r)) totDesc ??= valorDoRotulo(linhas, i, /DESCONTOS/);
    if (/RESUMO|TOTAL (DE |DOS )?(VENCIMENTOS|PROVENTOS|DESCONTOS)|SALARIO BASE|DECLARO/.test(r)) fimVerbas = true;
    // "Total Liquido" em alguns recibos é o total bruto: não usar como líquido
    if (/LIQUIDO/.test(r) && !/TOTAL LIQUIDO/.test(r)) { const x = valorDoRotulo(linhas, i, /LIQUIDO/); if (x != null && !v.liquido) v.liquido = x; continue; }
    if (/FGTS (DO )?MES|VALOR (DO )?FGTS|DEPOSITO (DO )?FGTS/.test(r)) {
      const x = valorDoRotulo(linhas, i, /FGTS (DO )?MES|VALOR (DO )?FGTS|DEPOSITO/);
      if (x != null && !achouFgts) { v.fgts = x; achouFgts = true; }
    }
    if (/BASE.*FGTS|FGTS.*BASE/.test(r)) baseFgts ??= valorDoRotulo(linhas, i, /BASE.*FGTS|FGTS.*BASE/);
    if (/BASE.*INSS|INSS.*BASE|SAL ?CONTR/.test(r)) baseInss ??= valorDoRotulo(linhas, i, /BASE.*INSS|INSS.*BASE|SAL ?CONTR/);
    if (/BASE.*IRRF|IRRF.*BASE|BASE.*IR\b/.test(r)) baseIrrf ??= valorDoRotulo(linhas, i, /BASE.*IRRF|IRRF.*BASE|BASE.*IR\b/);
    if (/SALARIO BASE|SAL BASE/.test(r)) salBase ??= valorDoRotulo(linhas, i, /SALARIO BASE|SAL BASE/);
    // linhas de verba: um texto (rubrica) e pelo menos um valor; ignora bases, totais e rodapé
    if (fimVerbas || (temCabecalho && xVenc == null)) continue;
    if (!ds.length || /BASE|TOTAL|LIQUIDO|FGTS|SAL ?CONTR|FAIXA/.test(r) || r.length < 3) continue;
    const valor = ds[ds.length - 1];
    const ehDesconto = xVenc != null && xDesc != null
      ? Math.abs(valor.x - xDesc) < Math.abs(valor.x - xVenc)
      : /INSS|IRRF|IMPOSTO|DESC|FALTA|ATRASO|ADIANT|VALE|CONTRIB|MERCADO|COMPRA|CONVENIO|CONSUMO/.test(r);
    const n = Math.abs(valor.v);
    if (ehDesconto) {
      if (/INSS/.test(r)) v.inss += n;
      else if (/IRRF|IMPOSTO DE RENDA|\bIR\b/.test(r)) v.irrf += n;
      else if (/FALTA|ATRASO|DSR S ?FALTA|AUSENCIA/.test(r)) v.faltas += n;
      else if (/MERCADO|COMPRA|CONVENIO|CONSUMO|MERCADORIA|EMPORIO/.test(r)) v.descontoMercado += n;
      else v.outrosDescontos += n;
    } else {
      if (/HORA.*EXTRA|\bH ?E\b|\bHE\b|\bDSR\b|REPOUSO|ADICIONAL NOTURNO/.test(r)) v.horasExtras += n;
      else if (/DOMINGO|\bVR\b|VALE REFEI|REFEICAO/.test(r)) v.domingos += n;
      else if (/CESTA/.test(r)) v.beneficio += n;
      else if (/SALARIO|DIAS (NORMAIS|TRABALHADOS)|HORAS NORMAIS|ORDENADO/.test(r) && !v.salario) v.salario = n;
      else v.outrosProventos += n;
    }
  }
  const somaVenc = v.salario + v.horasExtras + v.domingos + v.beneficio + v.outrosProventos;
  const somaDesc = v.inss + v.irrf + v.faltas + v.descontoMercado + v.outrosDescontos;
  if (totVenc != null && Math.abs(totVenc - somaVenc) > 0.05) {
    avisos.push(`Total de vencimentos do holerite (${totVenc.toFixed(2)}) não bate com a soma lida (${somaVenc.toFixed(2)}). Confira.`);
    if (totVenc > somaVenc) v.outrosProventos += totVenc - somaVenc;
  }
  if (totDesc != null && Math.abs(totDesc - somaDesc) > 0.05) {
    avisos.push(`Total de descontos do holerite (${totDesc.toFixed(2)}) não bate com a soma lida (${somaDesc.toFixed(2)}). Confira.`);
    if (totDesc > somaDesc) v.outrosDescontos += totDesc - somaDesc;
  }
  if (!v.liquido) v.liquido = Math.max(0, (totVenc ?? somaVenc) - (totDesc ?? somaDesc));
  if (!achouFgts) {
    v.fgts = Math.round(0.08 * (baseFgts ?? (totVenc ?? somaVenc) - v.beneficio) * 100) / 100;
    avisos.push("FGTS não veio escrito no holerite: calculei 8%.");
  }
  if (!v.salario) avisos.push("Não achei a linha do salário. Confira.");
  return { valores: v, avisos, bases: { salarioBase: salBase, inss: baseInss, fgts: baseFgts, irrf: baseIrrf, vencimentos: totVenc, descontos: totDesc } };
}

/** Valor total de uma guia (FGTS ou INSS): procura "total" e pega o valor; senão, o maior valor do PDF. */
export function lerValorGuia(linhas: Linha[]): number | null {
  for (let i = 0; i < linhas.length; i++) {
    const r = rotulo(linhas[i]);
    if (/VALOR TOTAL|TOTAL A RECOLHER|VALOR A RECOLHER|TOTAL DO DOCUMENTO|VALOR DO DOCUMENTO|TOTAL A PAGAR/.test(r)) {
      const x = valorDoRotulo(linhas, i, /TOTAL|RECOLHER|DOCUMENTO|PAGAR/);
      if (x) return Math.abs(x);
    }
  }
  const todos = linhas.flatMap((l) => dinheiros(l).map((d) => Math.abs(d.v)));
  return todos.length ? Math.max(...todos) : null;
}

/** Custo real do mês para a loja: tudo o que a pessoa ganhou + benefício + FGTS + reservas de 13º e 1/3 de férias. */
// Faltas e atrasos diminuem o custo (a loja paga menos). O desconto mercado NÃO muda o custo: a pessoa
// comprou mercadoria e devolve o valor no holerite (só diminui o líquido que ela recebe).
export function custoReal(v: ValoresFolha, recebe13: boolean, recebeFerias: boolean) {
  const bruto = v.salario + v.horasExtras + v.domingos + v.beneficio + v.outrosProventos - v.faltas;
  const remuneracao = Math.max(0, v.salario + v.horasExtras - v.faltas);
  const res13 = recebe13 ? remuneracao / 12 : 0;
  const resFerias = recebeFerias ? remuneracao / 36 : 0;
  return { bruto, reservas: res13 + resFerias, total: bruto + v.fgts + res13 + resFerias };
}
