// Comprovantes de pagamento em lote: o PDF que o banco gera depois de pagar vários boletos de uma vez.
// Cada comprovante é achado pelo código de barras (linha digitável) impresso nele; o valor e o vencimento
// saem do próprio código. Funções puras: recebem os pedaços de texto do PDF e a lista de boletos do site.
import { codigoDeBarras, lerCodigo, linhaValida, dvGeralOk } from "./leituraConta";

export type Comprovante = {
  pagina: number;
  codigo?: string; // 44 dígitos
  valor?: number;
  vencimento?: string;
  pagoEm?: string;
  beneficiario?: string;
};
export type BoletoParaComprovante = { id: string; fornecedor: string; valor: number; vencimento: string; codigoBarras?: string | null; pago: boolean };
export type Casado = { comprovante: Comprovante; boletoId: string; por: "codigo" | "valor" };

const so = (s: string) => s.replace(/\D/g, "");
const iso = (d: string) => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined; };
const valorBR = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

/** Linhas de texto de uma página (pedaços na mesma altura, da esquerda para a direita). */
function linhasDaPagina(itens: { x: number; y: number; texto: string }[]): string[] {
  const ord = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const out: { y: number; partes: string[] }[] = [];
  for (const it of ord) {
    const l = out.at(-1);
    if (l && Math.abs(l.y - it.y) < 3) l.partes.push(it.texto); else out.push({ y: it.y, partes: [it.texto] });
  }
  return out.map((l) => l.partes.join(" ").replace(/\s+/g, " ").trim());
}

/** Códigos de barras válidos num texto: primeiro a linha digitável no formato impresso; se não houver,
 * a primeira sequência válida de cada linha (47/48 números, ou os 44 do código de barras). */
const FORMATO = [
  /\b\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14}\b/g, // bancário (47)
  /\b8\d{10}[-\s]?\d\s+\d{11}[-\s]?\d\s+\d{11}[-\s]?\d\s+\d{11}[-\s]?\d\b/g, // consumo (48)
];
function codigosNoTexto(linhas: string[]): string[] {
  const achados: string[] = [];
  const add = (c: string | null) => { if (c && !achados.includes(c)) achados.push(c); };
  const texto = linhas.join("\n");
  for (const re of FORMATO) for (const m of texto.matchAll(re)) if (linhaValida(so(m[0]))) add(codigoDeBarras(so(m[0])));
  if (achados.length) return achados;
  const primeira = (d: string): string | null => {
    for (const n of [47, 48, 44])
      for (let i = 0; i + n <= d.length; i++) {
        const c = d.slice(i, i + n);
        const cod = n === 44 ? ((c[3] === "9" || c[0] === "8") && dvGeralOk(c) ? c : null) : linhaValida(c) ? codigoDeBarras(c) : null;
        if (cod) return cod;
      }
    return null;
  };
  for (let i = 0; i < linhas.length; i++) {
    const c = primeira(so(linhas[i])) ?? (/\d{20,}/.test(so(linhas[i])) ? primeira(so(linhas[i] + (linhas[i + 1] ?? ""))) : null);
    add(c);
  }
  return achados;
}

function depoisDe(linhas: string[], rotulo: RegExp): string | undefined {
  for (let i = 0; i < linhas.length; i++) {
    const m = rotulo.exec(linhas[i]);
    if (!m) continue;
    const resto = linhas[i].slice(m.index + m[0].length).replace(/^[\s:.-]+/, "").trim();
    return resto || linhas[i + 1]?.trim();
  }
  return undefined;
}

/** Lê os comprovantes do PDF: um por código de barras achado em cada página. */
export function lerComprovantes(itens: { pagina: number; x: number; y: number; texto: string }[]): Comprovante[] {
  const paginas = [...new Set(itens.map((i) => i.pagina))].sort((a, b) => a - b);
  const out: Comprovante[] = [];
  for (const p of paginas) {
    const linhas = linhasDaPagina(itens.filter((i) => i.pagina === p));
    const texto = linhas.join("\n");
    const dataPag = iso(depoisDe(linhas, /(data|realizad[oa]|efetuad[oa]|debitad[oa])\s*(do|de|em)?\s*(pagamento|débito|debito)?\s*(em)?/i) ?? "")
      ?? iso(/(\d{2}\/\d{2}\/\d{4})/.exec(texto)?.[1] ?? "");
    const benef = depoisDe(linhas, /(benefici[aá]rio|cedente|favorecido|raz[aã]o social)\b/i)?.replace(/\s+\d[\d./-]{10,}.*/, "").slice(0, 80);
    const codigos = codigosNoTexto(linhas);
    if (!codigos.length) {
      // Sem código (ex.: Pix): guarda o valor pago, para aparecer em "sem boleto no site".
      const v = /valor\s*(pago|total|do pagamento|cobrado)?\s*:?\s*R?\$?\s*([\d.]+,\d{2})/i.exec(texto);
      if (v) out.push({ pagina: p, valor: valorBR(v[2]), pagoEm: dataPag, beneficiario: benef });
      continue;
    }
    for (const c of codigos) {
      const l = lerCodigo(c);
      out.push({ pagina: p, codigo: c, valor: l?.valor, vencimento: l?.vencimento, pagoEm: dataPag, beneficiario: codigos.length === 1 ? benef : undefined });
    }
  }
  return out;
}

/** Casa cada comprovante com um boleto do site: primeiro pelo código de barras, depois pelo valor (vencimento mais perto). */
export function casarComprovantes(comps: Comprovante[], boletos: BoletoParaComprovante[]): { casados: Casado[]; sobras: Comprovante[] } {
  const livres = new Map(boletos.map((b) => [b.id, b]));
  const casados: Casado[] = [], sobras: Comprovante[] = [];
  const pend: Comprovante[] = [];
  for (const c of comps) {
    const b = c.codigo ? [...livres.values()].find((x) => x.codigoBarras && so(x.codigoBarras) === c.codigo) : undefined;
    if (b) { casados.push({ comprovante: c, boletoId: b.id, por: "codigo" }); livres.delete(b.id); } else pend.push(c);
  }
  const dias = (a: string, b: string) => Math.abs(+new Date(a + "T12:00:00Z") - +new Date(b + "T12:00:00Z")) / 86400000;
  for (const c of pend) {
    const ref = c.vencimento ?? c.pagoEm;
    const cand = c.valor == null ? [] : [...livres.values()]
      .filter((x) => Math.abs(x.valor - c.valor!) < 0.011 && (!ref || dias(x.vencimento, ref) <= 10))
      .sort((a, b) => Number(a.pago) - Number(b.pago) || (ref ? dias(a.vencimento, ref) - dias(b.vencimento, ref) : 0));
    if (cand[0]) { casados.push({ comprovante: c, boletoId: cand[0].id, por: "valor" }); livres.delete(cand[0].id); } else sobras.push(c);
  }
  return { casados, sobras };
}
