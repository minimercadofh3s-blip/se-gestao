"use client";
// Quadro das planilhas do Google: quando foram lidas e botão para ler agora.
import { useState, useTransition } from "react";
import { atualizarDasPlanilhas } from "@/app/(sistema)/acoes-planilhas";

export const quandoFoi = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", " às") : null;

export function AtualizarPlanilha({ titulo, ultima, erro }: { titulo: string; ultima: string | null; erro: string | null }) {
  const [rodando, iniciar] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const q = quandoFoi(ultima);
  return (
    <div className="planilha-sync">
      <div className="txt">
        <b>{titulo}</b>
        <span>{q ? "Lida em " + q : "Ainda não lida"} · o site lê sozinho a cada 30 min quando você usa o sistema</span>
        {msg ? <span className={msg.ok ? "ok" : "bad"}>{msg.texto}</span> : erro ? <span className="bad">Última leitura: {erro}</span> : null}
      </div>
      <button className="btn" disabled={rodando}
        onClick={() => iniciar(async () => { const r = await atualizarDasPlanilhas(); setMsg({ ok: r.ok, texto: r.mensagem }); })}>
        {rodando ? "Lendo as planilhas…" : "Atualizar das planilhas"}
      </button>
    </div>
  );
}
