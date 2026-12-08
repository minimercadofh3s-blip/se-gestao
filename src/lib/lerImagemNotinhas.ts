// Leitura das notinhas a partir da imagem já tratada (cinza): a página inteira primeiro e, depois, cada notinha
// cuja conta não fechou é lida de novo sozinha, ampliada, como um bloco de texto. O leitor (Tesseract) às vezes
// pula um pedaço da página inteira (ex.: a linha TOTAL VENDAS da Cielo); lendo a notinha sozinha, ele não pula.
// Fica num arquivo sem navegador para ser testado fora dele: quem chama passa a função que roda o leitor.
import { ampliar, anguloTorto, girar, type Cinza } from "./imagemCinza";
import { fitaPelasLeituras, lerNotinhas, type CampoLido, type LeituraNotinhas, type Tipo } from "./lerNotinhas";
import { palavrasDoTsv } from "./ocrNotinhas";

/** Roda o leitor numa imagem e devolve o TSV. `bloco` = ler como um bloco só de texto (uma notinha recortada). */
export type Leitor = (g: Cinza, bloco: boolean) => Promise<string>;

const PREFIXO: Record<Tipo, string> = { fita: "s_", cielo: "c_", pix: "p_", itau: "l_" };
const AVISO: Record<Tipo, RegExp> = { fita: /^Fita/, cielo: /^Cielo/, pix: /^Pix/, itau: /^Itaú/ };
const NOME: Record<Tipo, string> = { fita: "a fita do sistema", cielo: "a Cielo", pix: "o Pix", itau: "a máquina do Itaú" };

/** Quanto confiamos na leitura de uma notinha: campos conferidos pela soma valem mais. */
function nota(campos: Record<string, CampoLido>, tipo: Tipo): number {
  const p = PREFIXO[tipo];
  let n = 0;
  for (const [k, c] of Object.entries(campos)) if (k.startsWith(p) && c.valor > 0) n += c.estado === "lido" ? 3 : c.estado === "calculado" ? 2 : 1;
  if (campos[p + "total"]?.estado === "lido") n += 10;
  return n;
}
/** A notinha já saiu boa (conferida pela soma; o Pix não tem soma, basta ter valor e quantidade). */
function boa(campos: Record<string, CampoLido>, tipo: Tipo): boolean {
  if (tipo === "pix") return (campos.p_valor?.valor ?? 0) > 0 && (campos.p_qtd?.valor ?? 0) > 0;
  const t = campos[PREFIXO[tipo] + "total"];
  return t?.estado === "lido" && !Object.entries(campos).some(([k, c]) => k.startsWith(PREFIXO[tipo]) && c.estado === "confira");
}

export async function lerImagem(g: Cinza, ler: Leitor, etapa?: (msg: string) => void, depurar?: (tsv: string, largura: number) => void): Promise<LeituraNotinhas> {
  const tsv = await ler(g, false);
  depurar?.(tsv, g.w);
  const r = lerNotinhas(palavrasDoTsv(tsv), g.w);
  const poolsFita = r.poolFita ? [r.poolFita] : [];
  for (const tipo of ["fita", "cielo", "itau", "pix"] as Tipo[]) {
    const cx = r.caixas[tipo];
    if (!cx) continue;
    // A máquina do Itaú e o Pix imprimem os valores bem à direita, longe dos nomes: o recorte vai mais para a direita.
    const mais = tipo === "itau" || tipo === "pix" ? (cx.x1 - cx.x0) * 0.5 : 0;
    const m = 40, x0 = Math.max(0, Math.round(cx.x0 - m)), y0 = Math.max(0, Math.round(cx.y0 - m));
    const w = Math.min(g.w, Math.round(cx.x1 + m + mais)) - x0, h = Math.min(g.h, Math.round(cx.y1 + m)) - y0;
    if (w < 50 || h < 50) continue;
    // Cada notinha fica num ângulo no scanner: endireita a recortada pelo ângulo dela.
    const recorte = ampliar(g, 1, x0, y0, w, h);
    const reta = girar(recorte, anguloTorto(recorte));
    // Até duas tentativas, em tamanhos diferentes (o leitor erra números diferentes em cada tamanho).
    for (const alvo of [2600, 1900]) {
      if (boa(r.campos, tipo)) break;
      etapa?.(`Lendo ${NOME[tipo]} de novo, ampliada…`);
      const f = ampliar(reta, Math.min(3, alvo / Math.max(reta.w, reta.h)));
      const t2 = await ler(f, true);
      depurar?.(t2, f.w);
      const r2 = lerNotinhas(palavrasDoTsv(t2), f.w);
      if (tipo === "fita") {
        if (r2.poolFita) poolsFita.push(r2.poolFita);
        // Nenhuma leitura da fita fechou sozinha: junta os números de todas.
        if (r2.campos.s_total?.estado !== "lido" && poolsFita.length >= 2) {
          const juntos = fitaPelasLeituras(poolsFita);
          if (juntos) {
            r2.campos = { ...Object.fromEntries(Object.entries(r2.campos).filter(([k]) => !/^s_(total|dinheiro|debito|credito|pix|convenio)$/.test(k))), ...juntos };
            r2.avisos = r2.avisos.filter((a) => !AVISO.fita.test(a));
          }
        }
      }
      // Empate: fica a leitura recortada (o leitor se perde menos numa notinha sozinha).
      if (nota(r2.campos, tipo) < nota(r.campos, tipo)) continue;
      const p = PREFIXO[tipo];
      for (const k of Object.keys(r.campos)) if (k.startsWith(p)) delete r.campos[k];
      for (const [k, v] of Object.entries(r2.campos)) if (k.startsWith(p)) r.campos[k] = v;
      if (tipo === "fita") r.sangriaFita = r2.sangriaFita;
      r.avisos = [...r.avisos.filter((a) => !AVISO[tipo].test(a)), ...r2.avisos.filter((a) => AVISO[tipo].test(a))];
    }
  }
  // Notinha achada, mas nenhum valor lido: avisa (senão o campo fica vazio sem explicação).
  const TITULO: Record<Tipo, string> = { fita: "Fita do sistema", cielo: "Cielo", pix: "Pix Cielo", itau: "Máquina do Itaú" };
  const COMECO: Record<Tipo, string> = { fita: "Fita", cielo: "Cielo", pix: "Pix Cielo", itau: "Itaú" };
  for (const tipo of ["fita", "cielo", "pix", "itau"] as Tipo[]) {
    if (!r.achou.includes(TITULO[tipo]) || Object.entries(r.campos).some(([k, c]) => k.startsWith(PREFIXO[tipo]) && c.valor > 0)) continue;
    if (!r.avisos.some((a) => AVISO[tipo].test(a))) r.avisos.push(`${COMECO[tipo]}: achei a notinha, mas não consegui ler os valores. Digite os valores dela olhando no papel.`);
  }
  return r;
}
