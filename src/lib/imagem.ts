// Reduz a foto no próprio aparelho antes de enviar (no máximo 1600 px no lado maior, JPEG).
// Fatura fotografada fica com uns 300 KB e continua legível.
export async function reduzirFoto(f: File, lado = 1600): Promise<File> {
  if (!f.type.startsWith("image/") || f.type === "image/gif") return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

/** O site aceita até 4 MB por envio: acima disso o arquivo nem chega ao servidor. */
export const LIMITE_ENVIO = 3.8 * 1024 * 1024;
export const tamanhoMB = (n: number) => (n / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " MB";

/**
 * Deixa o arquivo leve antes de enviar:
 * - foto: reduz (reduzirFoto);
 * - PDF pesado (escaneado pelo celular, que é só imagem): vira uma imagem JPEG com as páginas uma embaixo da outra.
 *   PDF leve (baixado do site da empresa) passa como está.
 */
export async function prepararEnvio(f: File): Promise<File> {
  if (f.type.startsWith("image/")) return reduzirFoto(f);
  if (f.type !== "application/pdf" || f.size <= 1.5 * 1024 * 1024) return f;
  try {
    const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await f.arrayBuffer()));
    const largura = 1500, paginas = Math.min(pdf.numPages, 4);
    const imgs: ImageBitmap[] = [];
    for (let p = 1; p <= paginas; p++) {
      const vp = (await pdf.getPage(p)).getViewport({ scale: 1 });
      // Página muito comprida (conta escaneada): limita a ~10 milhões de pontos no total.
      const scale = Math.min(largura / vp.width, Math.sqrt(10e6 / paginas / (vp.width * vp.height)));
      const png = await renderPageAsImage(pdf, p, { scale });
      imgs.push(await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" })));
    }
    const c = document.createElement("canvas");
    c.width = Math.max(...imgs.map((i) => i.width));
    c.height = imgs.reduce((s, i) => s + i.height, 0);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    let y = 0;
    for (const i of imgs) { ctx.drawImage(i, 0, y); y += i.height; i.close(); }
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.8));
    return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}
