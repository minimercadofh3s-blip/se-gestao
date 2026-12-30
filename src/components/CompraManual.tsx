"use client";
// Compra lançada à mão em Boletos, na grade da semana: tocar abre "Chegou em" para pôr no dia certo.
import { useState, useTransition } from "react";
import { mudarDiaDaCompra } from "@/app/(sistema)/compras/acoesSemana";
import { separarFornecedor, type CompraDia } from "@/lib/planilhas/lerSemana";

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export function CompraManual({ c }: { c: CompraDia & { manual: { id: string; dia: string } } }) {
  const [aberto, setAberto] = useState(false);
  const [dia, setDia] = useState(c.manual.dia);
  const [msg, setMsg] = useState("");
  const [rodando, iniciar] = useTransition();
  const f = separarFornecedor(c.fornecedor);
  return (
    <div className="sem-item" title={c.fornecedor + " · " + c.venc}>
      <button type="button" onClick={() => setAberto(!aberto)} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer" }}>
        <div className="sem-linha"><span className="sem-f">{f.nome}</span><b>{brl(c.valor)}</b></div>
        <div className="sem-sub">{[f.detalhe, c.aVista ? c.venc.toLowerCase() : "vence " + c.venc, "mudar dia"].filter(Boolean).join(" · ")}</div>
      </button>
      {aberto && (
        <div style={{ display: "grid", gap: 6, marginTop: 6, background: "#fff7ed", borderRadius: 8, padding: 6 }}>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Chegou em
            <input type="date" value={dia} max={hojeSP()} onChange={(e) => setDia(e.target.value)} style={{ display: "block", width: "100%", minHeight: 34, border: "1px solid var(--line)", borderRadius: 8, padding: "4px 6px" }} />
          </label>
          <button className="btn" disabled={rodando || !dia || dia === c.manual.dia} onClick={() => iniciar(async () => { const r = await mudarDiaDaCompra(c.manual.id, dia); setMsg(r.texto); if (r.ok) setAberto(false); })}>{rodando ? "Salvando…" : "Salvar"}</button>
        </div>
      )}
      {msg && <div className="sem-sub" style={{ color: "var(--brand2)", fontWeight: 600 }}>{msg}</div>}
    </div>
  );
}
