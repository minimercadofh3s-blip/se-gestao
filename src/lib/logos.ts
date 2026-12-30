// Logo de cada loja (vai no alto dos PDFs). A imagem fica em public/logos; a loja é achada pelo CNPJ.
const POR_CNPJ: Record<string, string> = {
  "52557495000158": "/logos/mercado-esperanca.png", // Mercado Esperança · Loja 2
};

export function logoDaLoja(cnpj: string | null | undefined): string | null {
  return POR_CNPJ[String(cnpj ?? "").replace(/\D/g, "")] ?? null;
}
