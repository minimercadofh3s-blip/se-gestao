// Lê, no próprio navegador (nada sai do aparelho), a foto ou o PDF de uma conta/boleto:
// - código de barras e QR Code do Pix, com o leitor gratuito zxing (arquivo /zxing_reader.wasm, servido pelo próprio site);
// - PDF: desenha a página como imagem (para achar o código) e pega o texto, se houver, com o unpdf.
// As duas bibliotecas só são baixadas quando alguém escolhe um arquivo.
import { interpretarConta, type LeituraConta } from "./leituraConta";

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

async function codigosDaImagem(img: Blob): Promise<string[]> {
  const { readBarcodes } = await leitor();
  const r = await readBarcodes(img, { formats: ["ITF", "QRCode"], tryHarder: true, maxNumberOfSymbols: 6 });
  return r.filter((x) => x.isValid).map((x) => x.text);
}

const temBarras = (cs: string[]) => cs.some((c) => /^\d{44}$/.test(c.replace(/\D/g, "")));

async function lerPdf(arquivo: File): Promise<{ codigos: string[]; texto: string }> {
  const { getDocumentProxy, extractText, renderPageAsImage } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await arquivo.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  const codigos: string[] = [];
  // Contas costumam ter o código na 1ª página (às vezes na 2ª).
  for (let p = 1; p <= Math.min(pdf.numPages, 2) && !temBarras(codigos); p++) {
    const vp = (await pdf.getPage(p)).getViewport({ scale: 1 });
    // Duas tentativas: imagem grande (até ~12 milhões de pontos, limite seguro do iPhone) e uma menor.
    for (const pontos of [12e6, 5e6]) {
      const scale = Math.min(3, Math.sqrt(pontos / (vp.width * vp.height)));
      const png = await renderPageAsImage(pdf, p, { scale });
      codigos.push(...(await codigosDaImagem(new Blob([png as BlobPart], { type: "image/png" }))));
      if (temBarras(codigos)) break;
    }
  }
  return { codigos, texto: text };
}

/** Lê o arquivo e devolve o que conseguiu entender (pode vir vazio). Nunca dá erro: se falhar, devolve sem nada. */
export async function lerArquivoConta(arquivo: File): Promise<LeituraConta> {
  try {
    const { codigos, texto } = arquivo.type === "application/pdf"
      ? await lerPdf(arquivo)
      : { codigos: await codigosDaImagem(arquivo), texto: "" };
    return interpretarConta({ codigos, texto, nomeArquivo: arquivo.name });
  } catch (e) {
    console.warn("leitura da conta falhou", e);
    esquecerLeitor();
    return { fontes: [] };
  }
}
