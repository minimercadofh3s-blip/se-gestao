// Dados do resumo do dia em forma de imagem (Painel › "Mandar foto no WhatsApp").
// O Painel monta estes dados; a rota /api/resumo-imagem desenha a imagem (só para quem está logado).
export type Tom = "bom" | "ruim" | "";
export type ResumoFoto = {
  loja: string; data: string; hora: string;
  kpis: { rot: string; v: string; delta?: string; tom?: Tom; sub?: string }[];
  barras: { rot: string; v: number; ref: number | null; ontem?: boolean }[];
  linhas: { rot: string; v: string; tom?: Tom }[];
  pend: string[];
};

export const codificar = (r: ResumoFoto) => {
  const b = new TextEncoder().encode(JSON.stringify(r));
  let s = ""; b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const decodificar = (d: string): ResumoFoto | null => {
  try {
    const s = atob(d.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0)))) as ResumoFoto;
  } catch { return null; }
};
