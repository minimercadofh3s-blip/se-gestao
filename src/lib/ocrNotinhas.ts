// Lê, no próprio celular (nada sai do aparelho e não tem custo), a foto ou o PDF escaneado das notinhas do fechamento.
// Passos: 1) tira a sombra (divide pela "luz de fundo" da foto); 2) estica o contraste; 3) endireita a foto torta;
// 4) o Tesseract (leitor de texto gratuito, arquivos em /ocr do próprio site, modelo "padrao" em português) lê as palavras
// com a posição de cada uma; 5) lerNotinhas entende o que é cada valor e confere pelas somas.
// O mesmo tratamento foi testado nas fotos reais da loja (ver testes em lerNotinhas).
import { lerNotinhas, type LeituraNotinhas, type Palavra } from "./lerNotinhas";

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

/** Cinza, sem sombra e com contraste esticado. */
function tratar(bmp: ImageBitmap): HTMLCanvasElement {
  const esc = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
  const W = Math.round(bmp.width * esc), H = Math.round(bmp.height * esc);
  const c = tela(W, H), x = ctx2d(c);
  x.drawImage(bmp, 0, 0, W, H);
  // Luz de fundo: a foto reduzida 32 vezes e ampliada de volta fica só com as manchas de luz e sombra.
  const p = tela(W / 32, H / 32), px = ctx2d(p);
  px.imageSmoothingQuality = "high";
  px.drawImage(c, 0, 0, p.width, p.height);
  const f = tela(W, H), fx = ctx2d(f);
  fx.imageSmoothingEnabled = true; fx.imageSmoothingQuality = "high";
  fx.drawImage(p, 0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), fundo = fx.getImageData(0, 0, W, H).data, d = img.data;
  const cinza = new Uint8ClampedArray(W * H);
  const hist = new Array(256).fill(0);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const b = 0.299 * fundo[i] + 0.587 * fundo[i + 1] + 0.114 * fundo[i + 2] + 1;
    const v = Math.min(255, (g / b) * 255);
    cinza[j] = v; hist[cinza[j]]++;
  }
  // Contraste: ignora 1% mais escuro e 1% mais claro.
  const corte = (W * H) / 100;
  let lo = 0, hi = 255;
  for (let s = 0; lo < 255 && (s += hist[lo]) < corte; lo++);
  for (let s = 0; hi > 0 && (s += hist[hi]) < corte; hi--);
  const k = hi > lo ? 255 / (hi - lo) : 1;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = Math.max(0, Math.min(255, (cinza[j] - lo) * k));
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // Amplia para a leitura.
  const e2 = LADO_OCR / Math.max(W, H);
  if (e2 <= 1) return c;
  const g = tela(W * e2, H * e2), gx = ctx2d(g);
  gx.imageSmoothingQuality = "high";
  gx.drawImage(c, 0, 0, g.width, g.height);
  return g;
}

/** Ângulo (em graus) que deixa as linhas de texto retas: o que dá a maior variação entre linhas com e sem texto. */
function anguloTorto(c: HTMLCanvasElement): number {
  const esc = Math.min(1, 800 / Math.max(c.width, c.height));
  const w = Math.round(c.width * esc), h = Math.round(c.height * esc);
  const t = tela(w, h), tx = ctx2d(t);
  let melhor = 0, nota = -1;
  for (let a10 = -40; a10 <= 40; a10 += 2) {
    const rad = (a10 / 10) * (Math.PI / 180);
    tx.setTransform(1, 0, 0, 1, 0, 0);
    tx.fillStyle = "#fff"; tx.fillRect(0, 0, w, h);
    tx.translate(w / 2, h / 2); tx.rotate(rad); tx.translate(-w / 2, -h / 2);
    tx.drawImage(c, 0, 0, w, h);
    const d = tx.getImageData(0, 0, w, h).data;
    let ant = 0, s = 0;
    for (let y = 0; y < h; y++) {
      let n = 0;
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (d[i] < 128) n++;
      if (y) s += (n - ant) ** 2;
      ant = n;
    }
    if (s > nota) { nota = s; melhor = a10 / 10; }
  }
  return melhor;
}

function girar(c: HTMLCanvasElement, graus: number): HTMLCanvasElement {
  if (!graus) return c;
  const rad = graus * (Math.PI / 180), cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const W = c.width * cos + c.height * sin, H = c.width * sin + c.height * cos;
  const g = tela(W, H), gx = ctx2d(g);
  gx.fillStyle = "#fff"; gx.fillRect(0, 0, g.width, g.height);
  gx.translate(g.width / 2, g.height / 2); gx.rotate(rad);
  gx.drawImage(c, -c.width / 2, -c.height / 2);
  return g;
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
  let c = tratar(bmp);
  bmp.close();
  etapa?.("Endireitando a foto…");
  c = girar(c, anguloTorto(c));
  etapa?.("Baixando o leitor (só na primeira vez)…");
  const { createWorker, PSM } = await import("tesseract.js");
  const ocr = await createWorker("por", 1, {
    workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr/padrao",
    logger: (m) => { if (m.status === "recognizing text") etapa?.(`Lendo as notinhas… ${Math.round(m.progress * 100)}%`); },
  });
  try {
    await ocr.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    const { data } = await ocr.recognize(c, {}, { tsv: true });
    depurar?.(data.tsv ?? "", c.width);
    const r = lerNotinhas(palavrasDoTsv(data.tsv ?? ""), c.width);
    // A fita do sistema é a letra mais fraca (papel térmico, marca-d'água): se o total da sessão não saiu certo,
    // lê de novo só o pedaço da fita, ampliado, como um bloco de texto.
    const cx = r.caixaFita;
    if (cx && r.campos.s_total?.estado !== "lido") {
      etapa?.("Lendo a fita do sistema de novo, ampliada…");
      const m = 40, x0 = Math.max(0, cx.x0 - m), y0 = Math.max(0, cx.y0 - m);
      const w = Math.min(c.width, cx.x1 + m) - x0, h = Math.min(c.height, cx.y1 + m) - y0;
      const esc = Math.min(3, 2600 / Math.max(w, h));
      const f = tela(w * esc, h * esc), fx = ctx2d(f);
      fx.imageSmoothingQuality = "high";
      fx.drawImage(c, x0, y0, w, h, 0, 0, f.width, f.height);
      await ocr.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      const d2 = (await ocr.recognize(f, {}, { tsv: true })).data;
      depurar?.(d2.tsv ?? "", f.width);
      const r2 = lerNotinhas(palavrasDoTsv(d2.tsv ?? ""), f.width);
      if (r2.campos.s_total && (r2.campos.s_total.estado === "lido" || !r.campos.s_total?.valor)) {
        for (const k of Object.keys(r.campos)) if (k.startsWith("s_")) delete r.campos[k];
        for (const [k, v] of Object.entries(r2.campos)) if (k.startsWith("s_")) r.campos[k] = v;
        r.sangriaFita = r2.sangriaFita;
        r.avisos = [...r.avisos.filter((a) => !a.startsWith("Fita")), ...r2.avisos.filter((a) => a.startsWith("Fita"))];
      }
    }
    return r;
  } finally {
    await ocr.terminate();
  }
}
