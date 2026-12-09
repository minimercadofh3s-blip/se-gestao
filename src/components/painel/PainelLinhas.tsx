"use client";
// Painel em linhas: cada linha é uma história (começo, meio e fim) num carrossel horizontal.
// O quadro selecionado de todas as linhas fica no mesmo centro; as linhas andam juntas, para a direita, sem fim.
// Fundo: globo girando e números laranja caindo bem claros. Tudo para se o celular pedir menos movimento.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

export type Tom = "ok" | "bad" | "laranja" | "";
export type Quadro = {
  et: string;
  lado?: string;
  valor?: string;
  tom?: Tom;
  pill?: { texto: string; bom: boolean };
  cmp?: ReactNode[];
  linhas?: { a: string; b: string; tom?: Tom; forte?: boolean }[];
  barra?: { pct: number; marca?: number };
  barras?: { rot: string; txt: string; pct: number; hoje?: boolean }[];
  acoes?: { tom: "bad" | "warn" | "ok"; titulo: string; texto?: string; href?: string; botao?: string }[];
  vazio?: string;
  /** Para onde o quadro leva (se não tiver, usa o da linha). */
  mais?: { href: string; texto: string };
};
export type Linha = { n: string; titulo: string; sub: string; link?: { href: string; texto: string }; mais?: { href: string; texto: string }; quadros: Quadro[] };

const cls = (t?: Tom) => (t === "ok" ? " pl-ok" : t === "bad" ? " pl-bad" : t === "laranja" ? " pl-laranja" : "");

function QuadroV({ q, copia, mais }: { q: Quadro; copia: boolean; mais?: { href: string; texto: string } }) {
  return (
    <div className="pl-q" aria-hidden={copia || undefined}>
      <div className="pl-in" />
      <div className="pl-et">{q.et}{q.lado && <span>{q.lado}</span>}</div>
      {q.valor != null && <div className={"pl-v" + cls(q.tom)} data-conta>{q.valor}</div>}
      {q.pill && <span className={"pl-pill " + (q.pill.bom ? "ok" : "bad")}>{q.pill.texto}</span>}
      {q.cmp?.map((c, k) => <div key={k} className="pl-cmp">{c}</div>)}
      {q.barra && (
        <div className="pl-trilho">
          {q.barra.marca != null && <span className="pl-marca" style={{ left: Math.min(100, q.barra.marca * 100) + "%" }} />}
          <i style={{ ["--w" as string]: Math.min(100, Math.max(0, q.barra.pct * 100)) + "%" }} />
        </div>
      )}
      {q.linhas?.map((l, k) => <div key={k} className={"pl-ln" + (l.forte ? " forte" : "")}><span>{l.a}</span><b className={cls(l.tom).trim()}>{l.b}</b></div>)}
      {q.barras && (
        <div className="pl-barras">
          {q.barras.map((b, k) => (
            <div key={k} className={b.hoje ? "h" : ""}><em>{b.txt}</em><i style={{ ["--h" as string]: Math.max(2, b.pct * 100) + "%" }} />{b.rot}</div>
          ))}
        </div>
      )}
      {q.acoes?.map((a, k) => (
        <div key={k} className="pl-acao">
          <span className={"pl-lz " + a.tom} />
          <div><b>{a.titulo}</b>{a.texto && <small>{a.texto}</small>}</div>
          {a.href && a.botao && (copia ? <span className="pl-bt">{a.botao}</span> : <Link className="pl-bt" href={a.href}>{a.botao}</Link>)}
        </div>
      ))}
      {q.vazio && <div className="pl-cmp">{q.vazio}</div>}
      {mais && (copia ? <span className="pl-ver">{mais.texto} ›</span> : <Link className="pl-ver" href={mais.href}>{mais.texto} ›</Link>)}
    </div>
  );
}

type Controle = { proximo: () => void; parado: () => boolean };

function Fila({ l, registrar }: { l: Linha; registrar: (c: Controle) => () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const rotRef = useRef<HTMLSpanElement>(null);
  const n = l.quadros.length;
  const router = useRouter();
  const destino = (k: number) => l.quadros[k % n].mais ?? l.mais;
  // Três voltas da história: a do meio é a de verdade; as outras são cópias para sempre ter quadro dos dois lados.
  const todos = [...l.quadros, ...l.quadros, ...l.quadros];

  useEffect(() => {
    const f = ref.current!;
    const qs = Array.from(f.children) as HTMLElement[];
    const pts = Array.from(navRef.current!.querySelectorAll("button")) as HTMLButtonElement[];
    let parado = false;
    const pos = (q: HTMLElement) => q.offsetLeft - (f.clientWidth - q.clientWidth) / 2;
    const ir = (k: number, suave = true) => f.scrollTo({ left: pos(qs[Math.max(0, Math.min(qs.length - 1, k))]), behavior: suave ? "smooth" : "auto" });
    const marca = () => {
      const c = f.scrollLeft + f.clientWidth / 2;
      let m = 0, dm = Infinity;
      qs.forEach((q, k) => { const d = Math.abs(q.offsetLeft + q.clientWidth / 2 - c); if (d < dm) { dm = d; m = k; } });
      qs.forEach((q, k) => { q.classList.toggle("sel", k === m); q.classList.toggle("lado", k !== m); q.classList.toggle("esq", k < m); q.classList.toggle("dir", k > m); });
      pts.forEach((b, k) => b.classList.toggle("on", k === m % n));
      if (rotRef.current) rotRef.current.textContent = l.quadros[m % n].et;
      return m;
    };
    let fim = 0, raf = 0;
    const rolou = () => {
      cancelAnimationFrame(raf); raf = requestAnimationFrame(marca);
      clearTimeout(fim);
      fim = window.setTimeout(() => {
        const m = marca();
        if (m < n || m >= 2 * n) { f.scrollLeft += (m < n ? 1 : -1) * (pos(qs[n]) - pos(qs[0])); marca(); }
      }, 160);
    };
    const parar = () => { parado = true; };
    f.addEventListener("scroll", rolou, { passive: true });
    f.addEventListener("touchstart", parar, { passive: true });
    const roda = (e: WheelEvent) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) parar(); };
    f.addEventListener("wheel", roda, { passive: true });
    const cliques = qs.map((q, k) => {
      const h = (e: Event) => {
        if ((e.target as HTMLElement).closest("a, button, input, select, textarea, form")) return;
        // Quadro do centro: leva para a tela do assunto. Quadro do lado: traz para o centro.
        const d = destino(k);
        if (q.classList.contains("sel") && d) { router.push(d.href); return; }
        parar(); ir(k);
      };
      q.addEventListener("click", h); return () => q.removeEventListener("click", h);
    });
    const pc = pts.map((b, k) => { const h = () => { parar(); ir(n + k); }; b.addEventListener("click", h); return () => b.removeEventListener("click", h); });
    const sE = f.parentElement!.querySelector(".pl-sf.e") as HTMLButtonElement, sD = f.parentElement!.querySelector(".pl-sf.d") as HTMLButtonElement;
    const ant = () => { parar(); ir(marca() - 1); }, prox = () => { parar(); ir(marca() + 1); };
    sE.addEventListener("click", ant); sD.addEventListener("click", prox);
    let largF = 0;
    const iniciar = () => { if (f.clientWidth === largF) return; largF = f.clientWidth; ir(n, false); marca(); };
    const r0 = requestAnimationFrame(iniciar);
    window.addEventListener("resize", iniciar);
    const sair = registrar({ proximo: () => ir(marca() + 1), parado: () => parado });
    return () => {
      sair(); cancelAnimationFrame(r0); cancelAnimationFrame(raf); clearTimeout(fim);
      f.removeEventListener("scroll", rolou); f.removeEventListener("touchstart", parar); f.removeEventListener("wheel", roda);
      cliques.forEach((x) => x()); pc.forEach((x) => x());
      sE.removeEventListener("click", ant); sD.removeEventListener("click", prox);
      window.removeEventListener("resize", iniciar);
    };
  }, [l, n, registrar]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="pl-hist" aria-label={l.titulo}>
      <div className="pl-cab">
        <span className="pl-n">{l.n}</span><h2>{l.titulo}</h2><p>{l.sub}</p>
        {l.link && <Link href={l.link.href}>{l.link.texto} ›</Link>}
      </div>
      <div className="pl-palco">
        <div className="pl-fila" ref={ref}>
          {todos.map((q, k) => <QuadroV key={k} q={q} copia={k < n || k >= 2 * n} mais={q.mais ?? l.mais} />)}
        </div>
        <button className="pl-sf e" aria-label="Anterior">‹</button>
        <button className="pl-sf d" aria-label="Próximo">›</button>
      </div>
      <div className="pl-nav" ref={navRef}>
        {l.quadros.map((q, k) => <button key={k} aria-label={q.et} />)}
        <span className="pl-rot" ref={rotRef}>{l.quadros[0]?.et}</span>
      </div>
    </section>
  );
}

export function PainelLinhas({ topo, linhas }: { topo: ReactNode; linhas: Linha[] }) {
  const raiz = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const filas = useRef(new Set<Controle>());
  const registrar = useRef((c: Controle) => { filas.current.add(c); return () => { filas.current.delete(c); }; }).current;

  useEffect(() => {
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = raiz.current!;

    // Números que sobem contando quando a linha aparece.
    const ler = (t: string) => {
      const m = t.match(/^(.*?)(−|-)?\s*R\$\s*([\d.]+,\d{2})(.*)$/);
      return m ? { antes: m[1], neg: !!m[2], v: Number(m[3].replace(/\./g, "").replace(",", ".")), depois: m[4] } : null;
    };
    const fmt = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const anima = (h: Element) => {
      h.classList.add("vis");
      if (calmo) return;
      const alvos = Array.from(h.querySelectorAll<HTMLElement>("[data-conta]")).map((e) => ({ e, t: e.textContent ?? "", p: ler(e.textContent ?? "") })).filter((a) => a.p);
      const ini = performance.now();
      const passo = (agora: number) => {
        const k = Math.min(1, (agora - ini) / 1500), x = 1 - Math.pow(1 - k, 4);
        for (const a of alvos) a.e.textContent = k >= 1 ? a.t : `${a.p!.antes}${a.p!.neg ? "− " : ""}${fmt(a.p!.v * x)}${a.p!.depois}`;
        if (k < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); anima(e.target); } }), { threshold: 0.2 });
    el.querySelectorAll(".pl-hist").forEach((h) => io.observe(h));

    // As linhas andam juntas, para a direita.
    const auto = calmo ? 0 : window.setInterval(() => { if (!document.hidden) filas.current.forEach((f) => { if (!f.parado()) f.proximo(); }); }, 4500);

    // Chuva de números laranja bem clara.
    let parar = false, t = 0;
    const c = cv.current!, cx = c.getContext("2d");
    if (cx && !calmo) {
      const dpr = 1; // leve: a chuva é bem clara, não precisa de tela retina
      let W = 0, H = 0, ys: number[] = [];
      let larg = 0;
      const tam = () => { if (innerWidth === larg) return; larg = innerWidth; W = c.width = innerWidth * dpr; H = c.height = innerHeight * dpr; ys = Array.from({ length: Math.floor(innerWidth / 20) }, () => Math.random() * H); };
      tam(); window.addEventListener("resize", tam);
      const dig = "0123456789R$%,.+−";
      const chove = () => {
        if (parar) return;
        if (!document.hidden) {
          cx.fillStyle = "rgba(255,247,237,.2)"; cx.fillRect(0, 0, W, H); cx.font = `${12 * dpr}px Inter, sans-serif`;
          ys.forEach((y, i) => { cx.fillStyle = `rgba(234,88,12,${0.1 + 0.2 * Math.random()})`; cx.fillText(dig[(Math.random() * dig.length) | 0], i * 20 * dpr, y); ys[i] = y > H && Math.random() > 0.97 ? 0 : y + 14 * dpr; });
        }
        t = window.setTimeout(chove, 80);
      };
      chove();
      return () => { parar = true; clearTimeout(t); clearInterval(auto); io.disconnect(); window.removeEventListener("resize", tam); };
    }
    return () => { clearInterval(auto); io.disconnect(); };
  }, []);

  return (
    <div className="pl c12" ref={raiz}>
      <div className="pl-fundo" aria-hidden="true">
        <canvas ref={cv} />
        <div className="pl-globo">
          <svg viewBox="0 0 200 200" fill="none" stroke="#ea580c" strokeWidth=".35">
            <circle cx="100" cy="100" r="99" /><ellipse cx="100" cy="100" rx="99" ry="30" /><ellipse cx="100" cy="100" rx="99" ry="60" /><ellipse cx="100" cy="100" rx="99" ry="85" />
            <ellipse cx="100" cy="100" rx="30" ry="99" /><ellipse cx="100" cy="100" rx="60" ry="99" /><ellipse cx="100" cy="100" rx="85" ry="99" />
            <line x1="1" y1="100" x2="199" y2="100" /><line x1="100" y1="1" x2="100" y2="199" />
          </svg>
        </div>
      </div>
      {topo}
      {linhas.map((l) => <Fila key={l.n} l={l} registrar={registrar} />)}
    </div>
  );
}
