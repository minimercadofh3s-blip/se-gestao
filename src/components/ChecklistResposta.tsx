"use client";
// Resposta do gestor a um bloco do Checklist: texto opcional + "Marcar como feito" (ou desfazer).
import { useState, useTransition } from "react";
import { responderItem } from "@/app/(sistema)/checklist/acoes";

export function ChecklistResposta({ item, pergunta, feito, resposta, quem }: { item: string; pergunta?: string; feito: boolean; resposta: string; quem: string }) {
  const [texto, setTexto] = useState(resposta);
  const [erro, setErro] = useState<string | null>(null);
  const [indo, comecar] = useTransition();
  const enviar = (marcar: boolean) => comecar(async () => {
    setErro(null);
    const r = await responderItem(item, marcar, texto);
    if (!r.ok) setErro(r.erro ?? "Erro ao salvar.");
  });

  if (feito) {
    return (
      <div className="chk-resp feito">
        <div><b>✔ Feito</b> <span className="sub2">{quem}</span></div>
        {resposta && <p>{resposta}</p>}
        <button type="button" className="btn-sec" disabled={indo} onClick={() => enviar(false)}>{indo ? "…" : "Desfazer"}</button>
        {erro && <p className="erro">{erro}</p>}
      </div>
    );
  }
  return (
    <div className="chk-resp">
      {pergunta && <label htmlFor={"r-" + item}><b>{pergunta}</b></label>}
      <textarea id={"r-" + item} rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Resposta ou observação (opcional)" />
      <button type="button" className="btn" disabled={indo} onClick={() => enviar(true)}>{indo ? "Salvando…" : "Marcar como feito"}</button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
