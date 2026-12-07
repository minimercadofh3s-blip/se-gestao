// Leitura de conta/boleto SEM inteligência artificial e sem custo: usa o que já vem "escrito para máquina"
// no próprio papel:
// - o código de barras (44 números) ou a linha digitável (47 ou 48 números);
// - o QR Code do Pix (traz o nome de quem recebe e o valor);
// - o texto do PDF, quando o PDF veio do site da empresa (não é foto).
// Aqui só ficam as contas (funções puras); quem lê o arquivo é src/lib/lerArquivoConta.ts.

export type LeituraConta = {
  valor?: number;
  vencimento?: string;   // aaaa-mm-dd
  /** true quando o vencimento veio da leitura do texto impresso (pode errar: conferir com atenção). */
  vencimentoLido?: boolean;
  competencia?: string;  // aaaa-mm
  empresa?: string;
  conta?: string;
  documento?: string;
  /** Código de barras com 44 números (serve para pagar no banco). */
  codigo?: string;
  /** De onde veio cada coisa, para mostrar ao usuário. */
  fontes: string[];
};

const so = (s: string) => s.replace(/\D/g, "");
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Linha digitável de boleto bancário (47) ou de conta de consumo/tributo (48) → código de barras (44). */
export function codigoDeBarras(numeros: string): string | null {
  const n = so(numeros);
  if (n.length === 44) return n;
  if (n.length === 47) return n.slice(0, 4) + n.slice(32, 47) + n.slice(4, 9) + n.slice(10, 20) + n.slice(21, 31);
  if (n.length === 48 && n[0] === "8") return n.slice(0, 11) + n.slice(12, 23) + n.slice(24, 35) + n.slice(36, 47);
  return null;
}

/** Fator de vencimento do boleto bancário → data. Em 22/02/2025 o fator voltou a 1000. */
export function dataDoFator(fator: number, hoje = new Date()): string | null {
  if (!fator) return null;
  const novo = new Date(Date.UTC(2025, 1, 22) + (fator - 1000) * 86400000);
  const antigo = new Date(Date.UTC(1997, 9, 7) + fator * 86400000);
  // Fica com a data mais perto de hoje (boletos antigos ainda usam a base de 1997).
  const perto = Math.abs(+novo - +hoje) <= Math.abs(+antigo - +hoje) ? novo : antigo;
  return iso(perto);
}

/** Segmento da conta de consumo (2º número do código que começa com 8). */
const SEGMENTO: Record<string, string> = { "2": "Água e esgoto", "3": "Energia elétrica", "4": "Telefone / celular" };
/** Código da empresa no convênio de arrecadação (posições 16–19) → nome. */
const EMPRESA_ARRECADACAO: Record<string, string> = { "2:0097": "Sabesp" };

export function lerCodigo(codigo44: string, hoje = new Date()): Omit<LeituraConta, "fontes"> & { tipo: "banco" | "consumo" } | null {
  const c = so(codigo44);
  if (c.length !== 44) return null;
  if (c[0] === "8") {
    // Conta de consumo / tributo. O valor só é o valor de verdade quando o 3º número é 6 ou 8.
    const r: Omit<LeituraConta, "fontes"> & { tipo: "consumo" } = { tipo: "consumo", codigo: c };
    if (c[2] === "6" || c[2] === "8") { const v = Number(c.slice(4, 15)) / 100; if (v > 0) r.valor = v; }
    if (SEGMENTO[c[1]]) r.conta = SEGMENTO[c[1]];
    const emp = EMPRESA_ARRECADACAO[c[1] + ":" + c.slice(15, 19)];
    if (emp) r.empresa = emp;
    // Algumas empresas põem o vencimento (aaaammdd) logo depois do código da empresa. Só aceita se for plausível.
    const m = /^(20\d\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.exec(c.slice(19, 27));
    if (m) {
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      const dias = (+d - +hoje) / 86400000;
      if (dias > -120 && dias < 180) r.vencimento = iso(d);
    }
    return r;
  }
  const v = Number(c.slice(9, 19)) / 100;
  const venc = dataDoFator(Number(c.slice(5, 9)), hoje);
  return { tipo: "banco", codigo: c, ...(v > 0 ? { valor: v } : {}), ...(venc ? { vencimento: venc } : {}) };
}

/** Pix "copia e cola" / QR Code (padrão EMV): 59 = nome de quem recebe, 54 = valor. */
export function lerPix(texto: string): { nome?: string; valor?: number } | null {
  const t = texto.trim();
  if (!t.startsWith("000201")) return null;
  const r: { nome?: string; valor?: number } = {};
  for (let i = 0; i + 4 <= t.length; ) {
    const id = t.slice(i, i + 2), tam = Number(t.slice(i + 2, i + 4));
    if (!Number.isFinite(tam)) break;
    const v = t.slice(i + 4, i + 4 + tam);
    if (id === "59") r.nome = v.trim();
    if (id === "54" && Number(v) > 0) r.valor = Number(v);
    i += 4 + tam;
  }
  return r;
}

/** Empresas conhecidas → nome bonito e conta. Procura no texto do PDF, no nome do Pix e no nome do arquivo. */
const EMPRESAS: [RegExp, string, string][] = [
  [/\benel\b|eletropaulo/i, "Enel", "Energia elétrica"],
  [/sabesp/i, "Sabesp", "Água e esgoto"],
  [/semasa/i, "Semasa", "Água e esgoto"],
  [/comg[aá]s|naturgy/i, "Comgás", "Gás"],
  [/\bvivo\b|telef[oô]nica/i, "Vivo", "Telefone / celular"],
  [/\bclaro\b|\bnet servi/i, "Claro", "Telefone / celular"],
  [/\btim\b/i, "TIM", "Telefone / celular"],
  [/\becad\b/i, "ECAD", "ECAD (música ambiente)"],
  [/simples nacional|documento de arrecada[cç][aã]o do simples/i, "Receita Federal", "DAS – Simples Nacional"],
  [/\bfgts\b/i, "Caixa (FGTS)", "FGTS"],
];
export function empresaConhecida(...textos: (string | undefined)[]): { empresa: string; conta: string } | null {
  const t = textos.filter(Boolean).join(" \n ");
  for (const [re, empresa, conta] of EMPRESAS) if (re.test(t)) return { empresa, conta };
  return null;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const numeroBR = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const dataBR = (s: string) => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined; };

/** Texto de um PDF "de verdade" (baixado do site da empresa): vencimento, total, referência, nº da fatura. */
export function lerTexto(texto: string): Omit<LeituraConta, "fontes"> {
  const t = texto.replace(/[ \t]+/g, " ");
  const r: Omit<LeituraConta, "fontes"> = {};
  const venc = /venc[a-z.]*\s*(?:em|:)?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t);
  if (venc) r.vencimento = dataBR(venc[1]);
  const total = /(?:total\s+a\s+pagar|valor\s+a\s+pagar|valor\s+do\s+documento|valor\s+cobrado|total\s+da\s+fatura)[^\d]{0,20}(\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(t);
  if (total) r.valor = numeroBR(total[1]);
  const ref = /refer[eê]ncia[^\d\n]{0,20}(\d{2})\/(\d{4})/i.exec(t)
    ?? /refer[eê]ncia[^a-z\n]{0,20}([a-zç]{3})[a-zç]*[\s/.-]*(\d{4})/i.exec(t);
  if (ref) {
    const mes = /^\d+$/.test(ref[1]) ? Number(ref[1]) : MESES.indexOf(ref[1].toLowerCase().replace("ç", "c").slice(0, 3)) + 1;
    if (mes >= 1 && mes <= 12) r.competencia = `${ref[2]}-${String(mes).padStart(2, "0")}`;
  }
  const doc = /(?:n[º°o.]*\s*(?:da\s+)?(?:fatura|nota\s+fiscal|documento))\s*:?\s*([\w.\-/]{3,20})/i.exec(t);
  if (doc && /\d/.test(doc[1])) r.documento = doc[1];
  // Linha digitável escrita no PDF (com pontos e espaços).
  const linha = /\b8\d{10}[ .-]?\d[ .-]+\d{11}[ .-]?\d[ .-]+\d{11}[ .-]?\d[ .-]+\d{11}[ .-]?\d\b|\b\d{5}\.?\d{5}\s+\d{5}\.?\d{6}\s+\d{5}\.?\d{6}\s+\d\s+\d{14}\b/.exec(t);
  if (linha) { const c = codigoDeBarras(linha[0]); if (c) r.codigo = c; }
  return r;
}

/** Junta tudo: código de barras (mais confiável) > Pix > texto do PDF > nome do arquivo. */
export function interpretarConta(p: { codigos: string[]; texto?: string; nomeArquivo?: string; hoje?: Date }): LeituraConta {
  const hoje = p.hoje ?? new Date();
  const r: LeituraConta = { fontes: [] };
  const doTexto = p.texto ? lerTexto(p.texto) : {};
  const barras = [...p.codigos.map(codigoDeBarras), doTexto.codigo ?? null].find((c): c is string => !!c);
  const cod = barras ? lerCodigo(barras, hoje) : null;
  const pix = p.codigos.map(lerPix).find((x) => x) ?? null;

  if (cod) { Object.assign(r, Object.fromEntries(Object.entries(cod).filter(([k]) => k !== "tipo"))); r.fontes.push("código de barras"); }
  if (pix) {
    if (r.valor === undefined && pix.valor) r.valor = pix.valor;
    r.fontes.push("QR Code do Pix");
  }
  for (const k of ["valor", "vencimento", "competencia", "documento"] as const)
    if (r[k] === undefined && doTexto[k] !== undefined) (r as Record<string, unknown>)[k] = doTexto[k];
  if (p.texto && Object.keys(doTexto).length) r.fontes.push("texto do PDF");

  const conhecida = empresaConhecida(pix?.nome, p.texto?.slice(0, 4000), p.nomeArquivo);
  if (conhecida) { r.empresa ??= conhecida.empresa; r.conta = conhecida.conta; }
  else if (!r.empresa && pix?.nome) r.empresa = pix.nome.replace(/\s+/g, " ");

  // Conta de consumo (água, luz, gás, telefone): sem referência escrita, o consumo é o mês anterior ao vencimento.
  if (!r.competencia && r.vencimento && r.conta && /energia|água|gás|telefone|internet/i.test(r.conta)) {
    const [a, m] = r.vencimento.split("-").map(Number);
    r.competencia = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
  }
  return r;
}

/**
 * Data de vencimento lida da imagem (texto impresso perto do código de barras).
 * A leitura de imagem erra às vezes, então só aceita datas plausíveis (de 60 dias atrás a 120 dias à frente).
 * Perto do código costumam estar a data de emissão e a de vencimento: o vencimento é a mais tarde das duas.
 */
export function vencimentoDoTextoLido(texto: string, hoje = new Date()): string | undefined {
  const datas: string[] = [];
  for (const m of texto.matchAll(/(\d{2})\s?\/?\s?(\d{2})\s?\/\s?(20\d{2})/g)) {
    const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (d < 1 || d > 31 || mes < 1 || mes > 12) continue;
    const data = new Date(Date.UTC(a, mes - 1, d));
    if (data.getUTCDate() !== d) continue;
    const dias = (+data - +hoje) / 86400000;
    if (dias >= -60 && dias <= 120) datas.push(iso(data));
  }
  return datas.sort().at(-1);
}

const mod10 = (s: string) => { let t = 0; [...s].reverse().forEach((c, i) => { const p = Number(c) * (i % 2 === 0 ? 2 : 1); t += p > 9 ? p - 9 : p; }); return (10 - (t % 10)) % 10; };
const mod11Arrec = (s: string) => { let t = 0; [...s].reverse().forEach((c, i) => { t += Number(c) * (2 + (i % 8)); }); const r = t % 11; return r === 0 || r === 1 ? 0 : r === 10 ? 1 : 11 - r; };

/** Código de barras (44) → linha digitável (47 no boleto bancário, 48 na conta de consumo), com os dígitos verificadores. */
export function linhaDigitavel(codigo44: string): string | null {
  const c = so(codigo44);
  if (c.length !== 44) return null;
  if (c[0] === "8") {
    const dv = c[2] === "8" || c[2] === "9" ? mod11Arrec : mod10;
    return [0, 11, 22, 33].map((i) => c.slice(i, i + 11) + dv(c.slice(i, i + 11))).join("");
  }
  const c1 = c.slice(0, 4) + c.slice(19, 24), c2 = c.slice(24, 34), c3 = c.slice(34, 44);
  return c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + c[4] + c.slice(5, 19);
}

/** Linha digitável com espaços, como vem impressa no boleto (para ler; para copiar, use só os números). */
export function linhaFormatada(linha: string): string {
  const l = so(linha);
  if (l.length === 47) return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
  if (l.length === 48) return [0, 12, 24, 36].map((i) => `${l.slice(i, i + 11)}-${l[i + 11]}`).join(" ");
  return l;
}

/** Dígito geral do código de barras (posição 5 no bancário, 4 na conta de consumo) confere? */
export function dvGeralOk(c: string): boolean {
  if (c[0] === "8") {
    const resto = c.slice(0, 3) + c.slice(4);
    const dv = c[2] === "8" || c[2] === "9" ? mod11Arrec(resto) : mod10(resto);
    return dv === Number(c[3]);
  }
  const resto = c.slice(0, 4) + c.slice(5);
  let t = 0; [...resto].reverse().forEach((d, i) => { t += Number(d) * (2 + (i % 8)); });
  const dv = 11 - (t % 11);
  return (dv === 0 || dv === 10 || dv === 11 ? 1 : dv) === Number(c[4]);
}

/** A linha digitável (47 ou 48 números) é válida? Confere todos os dígitos verificadores, para não aceitar leitura errada. */
export function linhaValida(numeros: string): boolean {
  const l = so(numeros);
  if (l.length !== 47 && !(l.length === 48 && l[0] === "8")) return false;
  const c = codigoDeBarras(l);
  return !!c && linhaDigitavel(c) === l && dvGeralOk(c);
}

/** Acha a linha digitável num texto lido da foto (com pontos, espaços e quebras no meio). Só devolve se os dígitos conferem. */
export function linhaDoTextoLido(texto: string): string | null {
  const blocos = [...texto.split(/\n/).map(so), so(texto)];
  for (const d of blocos)
    for (const n of [47, 48])
      for (let i = 0; i + n <= d.length; i++) {
        const cand = d.slice(i, i + n);
        if (linhaValida(cand)) return cand;
      }
  return null;
}
