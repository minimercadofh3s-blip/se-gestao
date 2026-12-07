// Lê, no próprio navegador (nada sai do aparelho), a foto ou o PDF de uma conta/boleto:
// - código de barras e QR Code do Pix, com o leitor gratuito zxing (arquivo /zxing_reader.wasm, servido pelo próprio site);
// - PDF: desenha a página como imagem (para achar o código) e pega o texto, se houver, com o unpdf.
// - se o código de barras não traz o vencimento (conta de água/luz/telefone que começa com 8), lê a data
//   impressa logo acima do código com o Tesseract (leitor de texto gratuito, arquivos em /ocr do próprio site).
// As bibliotecas só são baixadas quando alguém escolhe um arquivo.
import { codigoDeBarras, interpretarConta, linhaDoTextoLido, vencimentoDoTextoLido, type LeituraConta } from "./leituraConta";

type Zxing = typeof import("zxing-wasm/reader");
let zx: Promise<Zxing> | null = null;
function leitor(): Promise<Zxing> {
  zx ??= import("zxing-wasm/reader").then((m) => {
    m.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path) } });
    return m;
  });
  return zx;
}
/** Se o leitor falhar (internet caiu no meio), tenta baixar de novo na próxima vez. */
function esquecerLeitor() {
  zx = null;
}

type Caixa = { x: number; y: number; w: number; h: number };
type Lido = { codigos: string[]; barras?: { img: Blob; caixa: Caixa } };

async function codigosDaImagem(img: Blob): Promise<Lido> {
  const { readBarcodes } = await leitor();
  const r = (await readBarcodes(img, { formats: ["ITF", "QRCode"], tryHarder: true, maxNumberOfSymbols: 6 })).filter((x) => x.isValid);
  const itf = r.find((x) => x.format === "ITF");
  let barras: Lido["barras"];
  if (itf) {
    const p = itf.position, xs = [p.topLeft.x, p.topRight.x, p.bottomLeft.x, p.bottomRight.x], ys = [p.topLeft.y, p.topRight.y, p.bottomLeft.y, p.bottomRight.y];
    const caixa = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    // Só quando o código está "deitado" (foto em pé, como a conta é lida).
    if (caixa.w > caixa.h * 2) barras = { img, caixa };
  }
  return { codigos: r.map((x) => x.text), barras };
}

/** Lê o texto impresso logo acima do código de barras (onde ficam vencimento e total) e acha a data. */
async function vencimentoImpresso({ img, caixa }: NonNullable<Lido["barras"]>): Promise<string | undefined> {
  const bmp = await createImageBitmap(img);
  const x0 = Math.max(0, caixa.x - caixa.w * 0.1), x1 = Math.min(bmp.width, caixa.x + caixa.w * 1.1);
  const y0 = Math.max(0, caixa.y - caixa.w * 0.75), y1 = caixa.y;
  const esc = Math.min(1, 2400 / (x1 - x0));
  const tela = document.createElement("canvas");
  tela.width = Math.round((x1 - x0) * esc); tela.height = Math.round((y1 - y0) * esc);
  const ctx = tela.getContext("2d")!;
  ctx.filter = "grayscale(1) contrast(1.3)";
  ctx.drawImage(bmp, x0, y0, x1 - x0, y1 - y0, 0, 0, tela.width, tela.height);
  bmp.close();
  const { createWorker, PSM } = await import("tesseract.js");
  const ocr = await createWorker("por", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr" });
  try {
    await ocr.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const { data } = await ocr.recognize(tela);
    return vencimentoDoTextoLido(data.text);
  } finally {
    await ocr.terminate();
  }
}

const temBarras = (cs: string[]) => cs.some((c) => /^\d{44}$/.test(c.replace(/\D/g, "")));

/**
 * Quando as barras não são lidas (foto tremida, de longe, com reflexo), lê os números impressos da linha digitável
 * com o Tesseract. Só aceita se todos os dígitos verificadores conferem (leitura errada é descartada).
 */
async function linhaPorOcr(img: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(img);
  const esc = Math.min(1.6, 2600 / Math.max(bmp.width, bmp.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(bmp.width * esc); tela.height = Math.round(bmp.height * esc);
  const ctx = tela.getContext("2d")!;
  ctx.filter = "grayscale(1) contrast(1.4)";
  ctx.drawImage(bmp, 0, 0, tela.width, tela.height);
  bmp.close();
  const { createWorker, PSM } = await import("tesseract.js");
  const ocr = await createWorker("por", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr" });
  try {
    for (const modo of [PSM.AUTO, PSM.SPARSE_TEXT]) {
      await ocr.setParameters({ tessedit_pageseg_mode: modo });
      const { data } = await ocr.recognize(tela);
      const l = linhaDoTextoLido(data.text);
      if (l) return l;
    }
    return null;
  } finally {
    await ocr.terminate();
  }
}

async function lerPdf(arquivo: File): Promise<Lido & { texto: string; pagina?: Blob }> {
  const { getDocumentProxy, extractText, renderPageAsImage } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await arquivo.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  const codigos: string[] = [];
  let barras: Lido["barras"];
  let pagina: Blob | undefined;
  // Contas costumam ter o código na 1ª página (às vezes na 2ª).
  for (let p = 1; p <= Math.min(pdf.numPages, 2) && !temBarras(codigos); p++) {
    const vp = (await pdf.getPage(p)).getViewport({ scale: 1 });
    // Duas tentativas: imagem grande (até ~12 milhões de pontos, limite seguro do iPhone) e uma menor.
    for (const pontos of [12e6, 5e6]) {
      const scale = Math.min(3, Math.sqrt(pontos / (vp.width * vp.height)));
      const png = await renderPageAsImage(pdf, p, { scale });
      const img = new Blob([png as BlobPart], { type: "image/png" });
      pagina ??= img;
      const lido = await codigosDaImagem(img);
      codigos.push(...lido.codigos);
      barras ??= lido.barras;
      if (temBarras(codigos)) break;
    }
  }
  return { codigos, barras, texto: text, pagina };
}

/** Lê o arquivo e devolve o que conseguiu entender (pode vir vazio). Nunca dá erro: se falhar, devolve sem nada. */
export async function lerArquivoConta(arquivo: File, onEtapa?: (msg: string) => void): Promise<LeituraConta> {
  try {
    const lido: Lido & { texto: string; pagina?: Blob } = arquivo.type === "application/pdf"
      ? await lerPdf(arquivo)
      : { ...(await codigosDaImagem(arquivo)), texto: "", pagina: arquivo };
    const { codigos, barras, texto } = lido;
    let r = interpretarConta({ codigos, texto, nomeArquivo: arquivo.name });
    // Barras não lidas: tenta os números impressos (linha digitável) na foto ou na página do PDF.
    if (!r.codigo && lido.pagina && !codigos.some((c) => codigoDeBarras(c))) {
      onEtapa?.("Lendo os números do código de barras…");
      const linha = await linhaPorOcr(lido.pagina).catch((e) => { console.warn("leitura da linha digitável falhou", e); return null; });
      if (linha) {
        r = interpretarConta({ codigos: [...codigos, linha], texto, nomeArquivo: arquivo.name });
        r.fontes = r.fontes.map((f) => (f === "código de barras" ? "números do código de barras" : f));
      }
    }
    if (!r.vencimento && barras) {
      onEtapa?.("Procurando a data de vencimento impressa…");
      const v = await vencimentoImpresso(barras).catch((e) => { console.warn("leitura da data falhou", e); return undefined; });
      if (v) {
        r.vencimento = v;
        r.vencimentoLido = true;
        r.fontes.push("texto impresso perto do código");
        if (!r.competencia && r.conta && /energia|água|gás|telefone|internet/i.test(r.conta)) {
          const [a, m] = v.split("-").map(Number);
          r.competencia = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
        }
      }
    }
    return r;
  } catch (e) {
    console.warn("leitura da conta falhou", e);
    esquecerLeitor();
    return { fontes: [] };
  }
}
