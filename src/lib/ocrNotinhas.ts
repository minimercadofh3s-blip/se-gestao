// Lê, no próprio celular (nada sai do aparelho e não tem custo), a foto ou o PDF escaneado das notinhas do fechamento.
// Passos: 1) tira a sombra (divide pela "luz de fundo" da foto); 2) estica o contraste; 3) endireita a foto torta;
// 4) o Tesseract (leitor de texto gratuito, arquivos em /ocr do próprio site, modelo "padrao" em português) lê as palavras
// com a posição de cada uma; 5) lerNotinhas entende o que é cada valor e confere pelas somas.
// O mesmo tratamento foi testado nas fotos reais da loja (ver testes em lerNotinhas).
import type { LeituraNotinhas, Palavra } from "./lerNotinhas";
import { ampliar, anguloTorto, girar, tratar, type Cinza } from "./imagemCinza";

const LADO_MAX = 2600;   // a foto é reduzida para isto antes do tratamento (memória do iPhone)
const LADO_OCR = 3000;   // e ampliada para isto na leitura (letra pequena da Cielo)

function tela(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

async function imagemDoArquivo(arquivo: File): Promise<ImageBitmap> {
  if (arquivo.type === "application/pdf") {
    const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await arquivo.arrayBuffer()));
    const vp = (await pdf.getPage(1)).getViewport({ scale: 1 });
    const scale = Math.min(4, LADO_MAX / Math.max(vp.width, vp.height));
    const png = await renderPageAsImage(pdf, 1, { scale });
    return createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));
  }
  return createImageBitmap(arquivo); // o navegador já gira a foto pela orientação do celular
}

// A imagem é tratada com contas nossas (cinza, um byte por ponto), e não com o desenho do navegador: o Safari do
// iPhone reduz, amplia e gira imagens de um jeito diferente do Chrome, e o leitor errava números só no iPhone.
function paraCinza(bmp: ImageBitmap): Cinza {
  const esc = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * esc), h = Math.round(bmp.height * esc);
  const c = tela(w, h), x = ctx2d(c);
  x.drawImage(bmp, 0, 0, w, h); // só reduz foto grande da câmera; PDF já vem no tamanho
  const rgba = x.getImageData(0, 0, w, h).data, d = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < d.length; i += 4, j++) d[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  return { w, h, d };
}

function paraTela(g: Cinza): HTMLCanvasElement {
  const c = tela(g.w, g.h), x = ctx2d(c), img = x.createImageData(g.w, g.h), d = img.data;
  for (let i = 0, j = 0; j < g.d.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = g.d[j]; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}

/** Palavras com posição, a partir da saída TSV do leitor (nível 5 = palavra). */
export function palavrasDoTsv(tsv: string): Palavra[] {
  return tsv.trim().split("\n").map((l) => l.split("\t")).filter((c) => c[0] === "5" && (c[11] ?? "").trim())
    .map((c) => ({ x: +c[6], y: +c[7], w: +c[8], h: +c[9], conf: +c[10], t: c[11], linha: `${c[2]}-${c[3]}-${c[4]}` }));
}

/** Lê o arquivo (foto ou PDF) e devolve os valores achados. `etapa` recebe mensagens para mostrar na tela. */
export async function lerFotoNotinhas(arquivo: File, etapa?: (msg: string) => void, depurar?: (tsv: string, largura: number) => void): Promise<LeituraNotinhas> {
  etapa?.("Preparando a foto…");
  const bmp = await imagemDoArquivo(arquivo);
  let g = tratar(paraCinza(bmp));
  bmp.close();
  etapa?.("Endireitando a foto…");
  g = girar(g, anguloTorto(g));
  // Amplia para a leitura (letra pequena da Cielo).
  const e2 = LADO_OCR / Math.max(g.w, g.h);
  if (e2 > 1) g = ampliar(g, e2);
  etapa?.("Baixando o leitor (só na primeira vez)…");
  const { createWorker, PSM } = await import("tesseract.js");
  const ocr = await createWorker("por", 1, {
    workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr/padrao",
    logger: (m) => { if (m.status === "recognizing text") etapa?.(`Lendo as notinhas… ${Math.round(m.progress * 100)}%`); },
  });
  try {
    const { lerImagem } = await import("./lerImagemNotinhas");
    return await lerImagem(g, async (img, bloco) => {
      await ocr.setParameters({ tessedit_pageseg_mode: bloco ? PSM.SINGLE_BLOCK : PSM.AUTO });
      return (await ocr.recognize(paraTela(img), {}, { tsv: true })).data.tsv ?? "";
    }, etapa, depurar);
  } finally {
    await ocr.terminate();
  }
}
