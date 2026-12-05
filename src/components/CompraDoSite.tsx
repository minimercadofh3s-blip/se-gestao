"use client";
// Compras › Semana: compra que veio de nota fiscal (marcada como Chegou no site). Tocando, abre o ajuste:
// dia em que chegou e vencimento/valor de cada boleto (ou a condição de pagamento, se ainda não tem boleto).
import { useState, useTransition } from "react";
import { ajustarBoletosDaNota, marcarSituacao, type Resposta } from "@/app/(sistema)/compras/notas/acoes";
import { EscolherCondicao } from "./NotasFiscais";
import type { CompraDia } from "@/lib/planilhas/lerSemana";

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const campo = { minHeight: 34, border: "1px solid var(--line)", borderRadius: 8, padding: "3px 8px" } as const;

export function CompraDoSite({ c }: { c: CompraDia & { site: NonNullable<CompraDia["site"]> } }) {
  const [aberto, setAberto] = useState(false);
  const [chegou, setChegou] = useState(c.site.chegou);
  const [bols, setBols] = useState(c.site.boletos.map((b) => ({ ...b, valorTxt: b.valor.toFixed(2).replace(".", ",") })));
  const [r, setR] = useState<Resposta | null>(null);
  const [rodando, iniciar] = useTransition();
  const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
  const soma = bols.reduce((t, b) => t + (num(b.valorTxt) || 0), 0);

  const salvar = () => iniciar(async () => {
    const partes: string[] = [];
    let ok = true;
    if (chegou !== c.site.chegou) { const x = await marcarSituacao(c.site.chave, "chegou", chegou); ok &&= x.ok; partes.push(x.texto); }
    const mudou = bols.filter((b, i) => b.vencimento !== c.site.boletos[i].vencimento || Math.abs(num(b.valorTxt) - c.site.boletos[i].valor) > 0.001);
    if (mudou.length) { const x = await ajustarBoletosDaNota(c.site.chave, mudou.map((b) => ({ id: b.id, vencimento: b.vencimento, valor: num(b.valorTxt) }))); ok &&= x.ok; partes.push(x.texto); }
    setR({ ok, texto: partes.join(" ") || "Nada mudou." });
  });

  return (
    <div style={{ borderTop: "1px solid var(--line)" }}>
      <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto}
        style={{ width: "100%", display: "flex", gap: 8, padding: "8px 12px", border: 0, background: aberto ? "#fff7ed" : "transparent", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5, overflowWrap: "anywhere" }}>{c.fornecedor}</div>
          <span className={"pill " + (c.aVista ? "p-mute" : c.site.semBoleto ? "p-warn" : "p-info")} style={{ marginTop: 3 }}>{c.aVista ? c.venc.toLowerCase() : "vence " + c.venc}</span>
          <span className="pill p-ok" style={{ marginTop: 3, marginLeft: 4 }}>NF {c.nota} · pelo site ✎</span>
        </div>
        <b style={{ whiteSpace: "nowrap" }}>{brl(c.valor)}</b>
      </button>

      {aberto && (
        <div style={{ padding: "8px 12px 12px", background: "#fffaf5", display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
            <b style={{ minWidth: 80 }}>Chegou em</b>
            <input type="date" value={chegou} onChange={(e) => setChegou(e.target.value)} style={campo} />
          </label>

          {bols.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <b style={{ fontSize: 13 }}>Boleto{bols.length > 1 ? "s" : ""}</b>
              {bols.map((b, i) => (
                <span key={b.id} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, minWidth: 64 }}>{bols.length > 1 ? `Parcela ${i + 1}` : "Vence"}</span>
                  <input type="date" value={b.vencimento} disabled={b.pago} onChange={(e) => setBols(bols.map((x, k) => (k === i ? { ...x, vencimento: e.target.value } : x)))} style={campo} />
                  <input inputMode="decimal" value={b.valorTxt} disabled={b.pago} aria-label="Valor" onChange={(e) => setBols(bols.map((x, k) => (k === i ? { ...x, valorTxt: e.target.value } : x)))} style={{ ...campo, width: 100 }} />
                  {b.pago && <span className="pill p-ok">pago</span>}
                </span>
              ))}
              {Math.abs(soma - c.valor) > 0.05 && <span style={{ fontSize: 12, color: "var(--bad)", fontWeight: 600 }}>Soma dos boletos {brl(soma)} · valor da nota {brl(c.valor)}</span>}
            </div>
          )}

          {c.site.semBoleto ? (
            <EscolherCondicao chave={c.site.chave} valor={c.valor} emissao={c.site.emissao} inicio={[]} sugestao={null}
              fechar={(x) => { if (x) setR(x); }} />
          ) : null}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <button className="btn" disabled={rodando} onClick={salvar}>{rodando ? "Salvando…" : "Salvar"}</button>
            <button className="btn-sec" disabled={rodando} onClick={() => setAberto(false)}>Fechar</button>
            {r && <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600, fontSize: 13 }}>{r.texto}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
