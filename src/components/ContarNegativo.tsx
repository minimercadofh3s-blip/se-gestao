"use client";
// Campo "Contei" de cada item negativo: digita o total contado e salva (a skill ajusta o estoque no retaguarda).
import { useState, useTransition } from "react";
import { salvarContagem } from "@/app/(sistema)/estoque/negativos/acoes";

export function ContarNegativo({ id, un, contado }: { id: string; un: string; contado: string }) {
  const [v, setV] = useState(contado);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [salvando, salvar] = useTransition();
  return (
    <span className="no-print" style={{ display: "inline-flex", gap: 4, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
      <input inputMode="decimal" value={v} onChange={(e) => { setV(e.target.value); setMsg(null); }} placeholder="Contei" aria-label={"Quanto contou do " + id}
        style={{ width: 74, minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "4px 8px", textAlign: "right" }} />
      <span className="sub2" style={{ fontSize: 12 }}>{un.toLowerCase()}</span>
      <button type="button" className="btn-sec" style={{ minHeight: 36, padding: "4px 10px" }} disabled={salvando || !v.trim()}
        onClick={() => salvar(async () => { const r = await salvarContagem(id, v); setMsg(r.ok ? { ok: true, t: "Salvo ✓" } : { ok: false, t: r.erro ?? "Erro" }); })}>
        {salvando ? "…" : "Salvar"}
      </button>
      {msg && <span style={{ flexBasis: "100%", textAlign: "right", fontSize: 12, color: msg.ok ? "var(--ok)" : "var(--bad)" }}>{msg.t}</span>}
    </span>
  );
}
