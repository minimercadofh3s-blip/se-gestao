"use client";
// Botão que puxa a planilha Fluxo de Caixa para o site e mostra quando foi a última leitura.
import { useState, useTransition } from "react";
import { atualizarDaPlanilha } from "@/app/(sistema)/vendas/acoes";

const quando = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", " às") : null;

export function AtualizarPlanilha({ ultima, erro }: { ultima: string | null; erro: string | null }) {
  const [rodando, iniciar] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const q = quando(ultima);
  return (
    <div className="planilha-sync">
      <div className="txt">
        <b>Planilha Fluxo de Caixa</b>
        <span>{q ? "Lida em " + q : "Ainda não lida"} · o site lê sozinho a cada 30 min quando você abre esta página</span>
        {msg ? <span className={msg.ok ? "ok" : "bad"}>{msg.texto}</span> : erro ? <span className="bad">Última leitura: {erro}</span> : null}
      </div>
      <button className="btn" disabled={rodando}
        onClick={() => iniciar(async () => { const r = await atualizarDaPlanilha(); setMsg({ ok: r.ok, texto: r.mensagem }); })}>
        {rodando ? "Lendo a planilha…" : "Atualizar da planilha"}
      </button>
    </div>
  );
}
