// Tratamento da foto das notinhas com contas próprias, sobre uma imagem em cinza (um byte por ponto).
// Não usa o desenho do navegador: assim o resultado é o mesmo no iPhone, no Android e no computador.
// Funções puras (testáveis fora do navegador).

export type Cinza = { w: number; h: number; d: Uint8ClampedArray };

/** Amplia (ou reduz) e gira, com interpolação bicúbica (letra mais nítida que a bilinear). */
export function transformar(g: Cinza, W: number, H: number, mapa: (X: number, Y: number) => [number, number]): Cinza {
  const d = new Uint8ClampedArray(W * H), wx = [0, 0, 0, 0], wy = [0, 0, 0, 0];
  const cub = (t: number, k: number[]) => { // Catmull-Rom
    const t2 = t * t, t3 = t2 * t;
    k[0] = (-t3 + 2 * t2 - t) / 2; k[1] = (3 * t3 - 5 * t2 + 2) / 2; k[2] = (-3 * t3 + 4 * t2 + t) / 2; k[3] = (t3 - t2) / 2;
  };
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const [sx, sy] = mapa(X, Y);
    if (sx < 0 || sy < 0 || sx > g.w - 1 || sy > g.h - 1) { d[Y * W + X] = 255; continue; }
    const x0 = Math.floor(sx), y0 = Math.floor(sy);
    cub(sx - x0, wx); cub(sy - y0, wy);
    let v = 0;
    for (let j = 0; j < 4; j++) {
      const yy = Math.min(g.h - 1, Math.max(0, y0 - 1 + j)) * g.w;
      let lin = 0;
      for (let i = 0; i < 4; i++) lin += wx[i] * g.d[yy + Math.min(g.w - 1, Math.max(0, x0 - 1 + i))];
      v += wy[j] * lin;
    }
    d[Y * W + X] = v;
  }
  return { w: W, h: H, d };
}
export const ampliar = (g: Cinza, esc: number, x0 = 0, y0 = 0, w = g.w, h = g.h) =>
  transformar(g, Math.round(w * esc), Math.round(h * esc), (X, Y) => [x0 + (X + 0.5) / esc - 0.5, y0 + (Y + 0.5) / esc - 0.5]);

/** Sem sombra (divide pela luz de fundo: média de cada quadrado de 32 pontos) e com contraste esticado. */
export function tratar(g: Cinza): Cinza {
  const B = 32, bw = Math.ceil(g.w / B), bh = Math.ceil(g.h / B), media = new Float32Array(bw * bh), n = new Float32Array(bw * bh);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const k = Math.floor(y / B) * bw + Math.floor(x / B); media[k] += g.d[y * g.w + x]; n[k]++; }
  for (let k = 0; k < media.length; k++) media[k] /= n[k] || 1;
  const fundo = (x: number, y: number) => {
    const fx = Math.max(0, Math.min(bw - 1, x / B - 0.5)), fy = Math.max(0, Math.min(bh - 1, y / B - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    return (media[y0 * bw + x0] * (1 - ax) + media[y0 * bw + x1] * ax) * (1 - ay) + (media[y1 * bw + x0] * (1 - ax) + media[y1 * bw + x1] * ax) * ay;
  };
  const d = new Uint8ClampedArray(g.d.length), hist = new Array(256).fill(0);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const i = y * g.w + x; d[i] = Math.min(255, (g.d[i] / (fundo(x, y) + 1)) * 255); hist[d[i]]++; }
  // Contraste: ignora 1% mais escuro e 1% mais claro.
  const corte = d.length / 100;
  let lo = 0, hi = 255;
  for (let s = 0; lo < 255 && (s += hist[lo]) < corte; lo++);
  for (let s = 0; hi > 0 && (s += hist[hi]) < corte; hi--);
  const k = hi > lo ? 255 / (hi - lo) : 1;
  for (let i = 0; i < d.length; i++) d[i] = (d[i] - lo) * k;
  return { w: g.w, h: g.h, d };
}

/** Ângulo (em graus) que deixa as linhas de texto retas: o que dá a maior variação entre linhas com e sem texto. */
export function anguloTorto(g: Cinza): number {
  const esc = Math.min(1, 800 / Math.max(g.w, g.h)), p = ampliar(g, esc);
  let melhor = 0, nota = -1;
  for (let a10 = -40; a10 <= 40; a10 += 2) {
    const rad = (a10 / 10) * (Math.PI / 180), cos = Math.cos(rad), sin = Math.sin(rad), cx = p.w / 2, cy = p.h / 2;
    let ant = 0, s = 0;
    for (let y = 0; y < p.h; y++) {
      let n = 0;
      for (let x = 0; x < p.w; x++) {
        // ponto da imagem original que cai em (x, y) depois de girar
        const sx = Math.round(cos * (x - cx) + sin * (y - cy) + cx), sy = Math.round(-sin * (x - cx) + cos * (y - cy) + cy);
        if (sx >= 0 && sy >= 0 && sx < p.w && sy < p.h && p.d[sy * p.w + sx] < 128) n++;
      }
      if (y) s += (n - ant) ** 2;
      ant = n;
    }
    if (s > nota) { nota = s; melhor = a10 / 10; }
  }
  return melhor;
}

export function girar(g: Cinza, graus: number): Cinza {
  if (!graus) return g;
  const rad = graus * (Math.PI / 180), cos = Math.cos(rad), sin = Math.sin(rad);
  const W = Math.round(g.w * Math.abs(cos) + g.h * Math.abs(sin)), H = Math.round(g.w * Math.abs(sin) + g.h * Math.abs(cos));
  return transformar(g, W, H, (X, Y) => {
    const dx = X - W / 2, dy = Y - H / 2;
    return [cos * dx + sin * dy + g.w / 2, -sin * dx + cos * dy + g.h / 2];
  });
}
