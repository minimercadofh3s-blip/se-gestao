"use client";
// Lupa do cabeçalho: busca em boletos, extrato do Itaú, notas fiscais e telas do site.
// Atalhos no computador: Ctrl+K ou a tecla "/".
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Svg } from "./Icone";

type Achado = { grupo: string; titulo: string; detalhe: string; href: string };

export function BuscaGeral() {
  const [aberto, setAberto] = useState(false);
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<Achado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [foco, setFoco] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const digitando = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !digitando)) { e.preventDefault(); setAberto(true); }
      if (e.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  useEffect(() => { if (aberto) setTimeout(() => campo.current?.focus(), 30); }, [aberto]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setAchados(null); return; }
    const c = new AbortController();
    const id = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await fetch("/api/busca?q=" + encodeURIComponent(t), { signal: c.signal });
        const j = (await r.json()) as { achados: Achado[] };
        setAchados(j.achados ?? []); setFoco(0);
      } catch { /* trocou o texto antes de responder */ }
      setBuscando(false);
    }, 250);
    return () => { clearTimeout(id); c.abort(); };
  }, [q]);

  const ir = (a: Achado) => { setAberto(false); setQ(""); setAchados(null); router.push(a.href); };
  const grupos = [...new Set((achados ?? []).map((a) => a.grupo))];

  return (
    <>
      <button type="button" className="busca-btn" onClick={() => setAberto(true)} aria-label="Buscar no site" title="Buscar (Ctrl+K)">
        <Svg nome="search" /><span className="busca-txt">Buscar</span><kbd>Ctrl K</kbd>
      </button>
      {aberto && (
        <div className="busca-fundo" onClick={() => setAberto(false)}>
          <div className="busca-caixa" role="dialog" aria-label="Busca geral" onClick={(e) => e.stopPropagation()}>
            <div className="busca-campo">
              <Svg nome="search" />
              <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Fornecedor, valor (1.234,56), nº da nota ou tela"
                aria-label="O que você procura?"
                onKeyDown={(e) => {
                  const l = achados ?? [];
                  if (e.key === "ArrowDown") { e.preventDefault(); setFoco((f) => Math.min(f + 1, l.length - 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setFoco((f) => Math.max(f - 1, 0)); }
                  if (e.key === "Enter" && l[foco]) ir(l[foco]);
                }} />
              <button type="button" className="btn-link" onClick={() => setAberto(false)}>Fechar</button>
            </div>
            <div className="busca-lista">
              {q.trim().length < 2 && <p className="busca-dica">Digite pelo menos 2 letras. Dá para buscar pelo nome do fornecedor, pelo valor (ex.: 1.234,56), pelo número da nota ou pelo nome de uma tela (ex.: férias).</p>}
              {buscando && !achados && <p className="busca-dica">Buscando…</p>}
              {achados && !achados.length && !buscando && <p className="busca-dica">Nada encontrado para “{q.trim()}”.</p>}
              {grupos.map((g) => (
                <div key={g}>
                  <h3>{g}</h3>
                  {achados!.filter((a) => a.grupo === g).map((a) => {
                    const k = achados!.indexOf(a);
                    return (
                      <button key={k} type="button" className={"busca-item" + (k === foco ? " on" : "")} onMouseEnter={() => setFoco(k)} onClick={() => ir(a)}>
                        <b>{a.titulo}</b><small>{a.detalhe}</small>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
