"use client";
// Código de barras do boleto: copia a linha digitável para pagar pelo app do banco sem o papel em mãos.
import { useRef, useState, useTransition } from "react";
import { lerArquivoConta } from "@/lib/lerArquivoConta";
import { salvarCodigoBarras } from "@/app/(sistema)/boletos/acoes";
import { linhaDigitavel, linhaFormatada } from "@/lib/leituraConta";

async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); return true; } catch {
    const t = document.createElement("textarea"); t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok;
  }
}

/** Botões da linha do boleto: "Copiar código" (quando tem) e o painel para ver, incluir ou trocar o código. */
export function CodigoBoleto({ id, codigo, podeIncluir }: { id: string; codigo?: string; podeIncluir: boolean }) {
  const [atual, setAtual] = useState(codigo ?? "");
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const [lendo, setLendo] = useState("");
  const arq = useRef<HTMLInputElement>(null);
  const lerArquivo = async (f?: File) => {
    if (!f) return;
    setErro(""); setLendo("Lendo o arquivo…");
    const l = await lerArquivoConta(f, setLendo);
    setLendo("");
    if (l.codigo) salvar(l.codigo);
    else setErro("Não encontrei o código de barras neste arquivo. Tente uma foto mais de perto, com o código inteiro e sem reflexo, ou cole os números.");
  };
  const linha = atual ? linhaDigitavel(atual) ?? atual : "";
  if (!atual && !podeIncluir) return null;
  const copiarLinha = async () => { if (await copiar(linha)) { setCopiado(true); setTimeout(() => setCopiado(false), 2500); } else setErro("Não foi possível copiar. Toque e segure a linha para copiar."); };
  const salvar = (valor: string) => iniciar(async () => {
    setErro("");
    const r = await salvarCodigoBarras(id, valor);
    if (!r.ok) { setErro(r.erro ?? "Não foi possível salvar."); return; }
    setAtual(r.codigo ?? ""); setTexto(""); setAberto(false);
  });
  return (
    <>
      {atual ? (
        <>
          <button type="button" className={"cb-btn" + (copiado ? " ok" : "")} onClick={copiarLinha} title="Copia a linha digitável para colar no app do banco">
            {copiado ? "✓ Copiado" : "⧉ Copiar código"}
          </button>
          <button type="button" className="cb-ver" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>{aberto ? "fechar" : "ver"}</button>
        </>
      ) : (
        <button type="button" className="cb-btn vazio" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>+ código de barras</button>
      )}
      {aberto && (
        <div className="cb-painel">
          {atual && <div className="cb-linha" onClick={copiarLinha}>{linhaFormatada(linha)}</div>}
          <div className="cb-form">
            <input value={texto} onChange={(e) => setTexto(e.target.value)} inputMode="numeric" placeholder={atual ? "Trocar: cole o novo código ou a linha digitável" : "Cole o código de barras ou a linha digitável"} aria-label="Código de barras" />
            <button type="button" className="btn-sec" disabled={salvando || !!lendo || !texto.trim()} onClick={() => salvar(texto)}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="btn-sec" disabled={salvando || !!lendo} onClick={() => arq.current?.click()}>📷 Ler de foto ou PDF</button>
            <input ref={arq} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { lerArquivo(e.target.files?.[0]); e.target.value = ""; }} />
            {atual && <button type="button" className="cb-ver" disabled={salvando} onClick={() => salvar("")}>apagar código</button>}
          </div>
        </div>
      )}
      {lendo && <span className="cb-lendo">{lendo}</span>}
      {erro && <span className="cb-erro">{erro}</span>}
    </>
  );
}
