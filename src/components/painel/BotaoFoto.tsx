"use client";
// Painel: manda o resumo do dia como IMAGEM (estilo dashboard). No celular abre o "Compartilhar" com a foto pronta
// (escolha o WhatsApp); no computador, baixa a imagem. O texto continua no botão "em texto".
import { useState } from "react";

export function BotaoFoto({ d, texto, nome }: { d: string; texto: string; nome: string }) {
  const [msg, setMsg] = useState("");
  const mandar = async () => {
    setMsg("Montando a foto…");
    try {
      const r = await fetch("/api/resumo-imagem?d=" + d);
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      const arq = new File([blob], nome, { type: "image/png" });
      if (navigator.canShare?.({ files: [arq] })) {
        await navigator.share({ files: [arq], title: "Resumo do dia" }).catch(() => {});
        setMsg("");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = nome; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        setMsg("Foto baixada. Anexe no WhatsApp Web.");
      }
    } catch { setMsg("Não consegui montar a foto. Tente de novo."); }
  };
  return (
    <div className="whats-acoes">
      <button type="button" className="btn-whats" onClick={mandar}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>
        Mandar foto no WhatsApp
      </button>
      <a className="whats-texto" href={"https://wa.me/?text=" + encodeURIComponent(texto)} target="_blank" rel="noopener noreferrer">ou mandar em texto</a>
      {msg && <span className="whats-msg">{msg}</span>}
    </div>
  );
}
