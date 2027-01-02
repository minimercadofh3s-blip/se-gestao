// Lê, no próprio navegador, o código de barras do produto (EAN-13, EAN-8, UPC, Code 128) de uma foto.
// Usa o leitor gratuito zxing (arquivo /zxing_reader.wasm, servido pelo próprio site). Nada sai do aparelho.
type Zxing = typeof import("zxing-wasm/reader");
let zx: Promise<Zxing> | null = null;
function leitor(): Promise<Zxing> {
  zx ??= import("zxing-wasm/reader").then((m) => {
    m.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path) } });
    return m;
  });
  return zx;
}

/** Código lido da foto, ou null se não achou nenhum. */
export async function lerCodigoProduto(img: Blob): Promise<string | null> {
  try {
    const { readBarcodes } = await leitor();
    const r = (await readBarcodes(img, { formats: ["EAN13", "EAN8", "UPCA", "UPCE", "Code128"], tryHarder: true, maxNumberOfSymbols: 3 })).filter((x) => x.isValid && x.text);
    return r[0]?.text.trim() ?? null;
  } catch {
    zx = null; // internet caiu no meio: tenta baixar o leitor de novo na próxima foto
    return null;
  }
}
