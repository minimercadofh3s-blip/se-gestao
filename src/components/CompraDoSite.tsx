"use client";
// Compras › Semana: compra que veio de nota fiscal (marcada como Chegou no site). Tocando, abre o ajuste:
// dia em que chegou e vencimento/valor de cada boleto (ou a condição de pagamento, se ainda não tem boleto).
import { useState, useTransition } from "react";
import { ajustarBoletosDaNota, marcarSituacao, type Resposta } from "@/app/(sistema)/compras/notas/acoes";
import { EscolherCondicao } from "./NotasFiscais";
import type { CompraDia } from "@/lib/planilhas/lerSemana";

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mais7 = (iso: string) => new Date(Date.parse(iso + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
const campo = { minHeight: 34, border: "1px solid var(--line)", borderRadius: 8, padding: "3px 8px" } as const;

export function CompraDoSite({ c }: { c: CompraDia & { site: NonNullable<CompraDia["site"]> } }) {
  const [aberto, setAberto] = useState(false);
  const nota = c.site.valorNota;
  const [chegou, setChegou] = useState(c.site.chegou);
  type Linha = { id?: string; vencimento: string; valorTxt: string; pago: boolean };
  const txt = (v: number) => v.toFixed(2).replace(".", ",");
  const [bols, setBols] = useState<Linha[]>(c.site.boletos.map((b) => ({ id: b.id, vencimento: b.vencimento, valorTxt: txt(b.valor), pago: b.pago })));
  const [removidos, setRemovidos] = useState<string[]>([]);
  const [r, setR] = useState<Resposta | null>(null);
  const [rodando, iniciar] = useTransition();
  const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
  const soma = bols.reduce((t, b) => t + (num(b.valorTxt) || 0), 0);
  // Total a pagar nos boletos: começa igual ao que está lançado; se o fornecedor deu desconto no boleto, fica menor que a nota
  const [totalTxt, setTotalTxt] = useState(txt(c.site.boletos.length ? c.site.boletos.reduce((t, b) => t + b.valor, 0) : nota));
  const total = num(totalTxt) || 0;
  /** Reparte `quanto` igualmente entre as parcelas em aberto de `lista` (centavos na última). */
  const repartir = (lista: typeof bols, quanto: number) => {
    const abertas = lista.filter((b) => !b.pago).length;
    if (!abertas || quanto <= 0) return lista;
    const cada = Math.floor((quanto / abertas) * 100) / 100;
    let k = 0;
    return lista.map((b) => (b.pago ? b : { ...b, valorTxt: txt(++k === abertas ? Math.round((quanto - cada * (abertas - 1)) * 100) / 100 : cada) }));
  };
  const pagos = bols.filter((b) => b.pago).reduce((t, b) => t + num(b.valorTxt), 0);

  /** Mudou o valor de uma parcela: as parcelas em aberto DEPOIS dela dividem igualmente o que falta para fechar a nota. */
  const mudarValor = (i: number, t: string) => {
    const seguintes = bols.map((b, k) => (k > i && !b.pago ? k : -1)).filter((k) => k >= 0);
    if (!seguintes.length) {
      // Última parcela (ou boleto único): o total dos boletos passa a ser a soma (ex.: boleto com desconto)
      const nova = bols.map((x, k) => (k === i ? { ...x, valorTxt: t } : x));
      setBols(nova); setTotalTxt(txt(nova.reduce((tot, b) => tot + (num(b.valorTxt) || 0), 0))); return;
    }
    const fixo = bols.reduce((tot, y, j) => tot + (seguintes.includes(j) ? 0 : (j === i ? num(t) : num(y.valorTxt)) || 0), 0);
    const falta = Math.round((total - fixo) * 100) / 100;
    const cada = Math.floor((falta / seguintes.length) * 100) / 100;
    const ult = seguintes.at(-1);
    setBols(bols.map((x, k) => k === i ? { ...x, valorTxt: t }
      : seguintes.includes(k) && falta > 0 ? { ...x, valorTxt: txt(k === ult ? Math.round((falta - cada * (seguintes.length - 1)) * 100) / 100 : cada) } : x));
  };
  const descontoLancado = c.site.boletos.length ? nota - c.site.boletos.reduce((t, b) => t + b.valor, 0) : 0;
  const salvar = () => iniciar(async () => {
    const partes: string[] = [];
    let ok = true;
    if (chegou !== c.site.chegou) { const x = await marcarSituacao(c.site.chave, "chegou", chegou); ok &&= x.ok; partes.push(x.texto); }
    const orig = new Map(c.site.boletos.map((b) => [b.id, b]));
    const atualizar = bols.filter((b) => b.id && !b.pago && (b.vencimento !== orig.get(b.id)!.vencimento || Math.abs(num(b.valorTxt) - orig.get(b.id)!.valor) > 0.001))
      .map((b) => ({ id: b.id!, vencimento: b.vencimento, valor: num(b.valorTxt) }));
    const novos = bols.filter((b) => !b.id).map((b) => ({ vencimento: b.vencimento, valor: num(b.valorTxt) }));
    if (atualizar.length || novos.length || removidos.length) {
      const x = await ajustarBoletosDaNota(c.site.chave, { atualizar, novos, remover: removidos }); ok &&= x.ok; partes.push(x.texto);
      if (x.ok) setRemovidos([]);
    }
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
          {descontoLancado > 0.005 && <span className="pill p-ok" style={{ marginTop: 3, marginLeft: 4 }}>desconto {brl(descontoLancado)}</span>}
        </div>
        <span style={{ textAlign: "right" }}>
          <b style={{ whiteSpace: "nowrap" }}>{brl(c.valor)}</b>
          {descontoLancado > 0.005 && <span className="sub2" style={{ display: "block", fontSize: 11.5, textDecoration: "line-through", whiteSpace: "nowrap" }}>{brl(nota)}</span>}
        </span>
      </button>

      {aberto && (
        <div style={{ padding: "8px 12px 12px", background: "#fffaf5", display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
            <b style={{ minWidth: 80 }}>Chegou em</b>
            <input type="date" value={chegou} onChange={(e) => setChegou(e.target.value)} style={campo} />
          </label>

          {bols.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <b style={{ fontSize: 13 }}>{bols.length > 1 ? "Parcelas (mudou um valor? as seguintes dividem o que falta)" : "Boleto (vencimento e valor)"}</b>
              {bols.map((b, i) => (
                <span key={b.id ?? "novo" + i} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, minWidth: 22, fontWeight: 600 }} title={`Parcela ${i + 1}`}>{i + 1}ª</span>
                  <input type="date" value={b.vencimento} disabled={b.pago} onChange={(e) => setBols(bols.map((x, k) => (k === i ? { ...x, vencimento: e.target.value } : x)))} style={campo} />
                  <input inputMode="decimal" value={b.valorTxt} disabled={b.pago} aria-label="Valor" onChange={(e) => mudarValor(i, e.target.value)} style={{ ...campo, width: 84 }} />
                  {b.pago ? <span className="pill p-ok">pago</span>
                    : bols.length > 1 && <button type="button" className="btn-sec" aria-label={`Tirar parcela ${i + 1}`} style={{ minHeight: 32, padding: "2px 8px" }}
                        onClick={() => { if (!b.id || confirm(`Tirar a parcela ${i + 1} (${b.valorTxt}) de Boletos?`)) { if (b.id) setRemovidos([...removidos, b.id]); setBols(bols.filter((_, k) => k !== i)); } }}>✕</button>}
                </span>
              ))}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }}
                  onClick={() => { const ult = bols.at(-1)!.vencimento; setBols([...bols, { vencimento: mais7(ult), valorTxt: "", pago: false }]); }}>+ Parcela</button>
                <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }}
                  onClick={() => setBols(repartir(bols, Math.round((total - pagos) * 100) / 100))}>Dividir igual</button>
              </div>
              <label style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13, marginTop: 4 }}>
                <b>Total dos boletos</b>
                <input inputMode="decimal" value={totalTxt} aria-label="Total dos boletos"
                  onChange={(e) => { setTotalTxt(e.target.value); const t = num(e.target.value); if (t > 0) setBols(repartir(bols, Math.round((t - pagos) * 100) / 100)); }}
                  style={{ ...campo, width: 100 }} />
                <span className="sub2" style={{ fontSize: 12 }}>nota {brl(nota)}</span>
              </label>
              {nota - total > 0.005 && <span style={{ fontSize: 12.5, color: "var(--ok)", fontWeight: 600 }}>Desconto do fornecedor no boleto: {brl(nota - total)} (a compra passa a valer {brl(total)})</span>}
              {total - nota > 0.005 && <span style={{ fontSize: 12.5, color: "var(--bad)", fontWeight: 600 }}>Boletos {brl(total - nota)} acima do valor da nota</span>}
              {Math.abs(soma - total) > 0.05 && <span style={{ fontSize: 12, color: "var(--bad)", fontWeight: 600 }}>As parcelas somam {brl(soma)}, mas o total dos boletos é {brl(total)}</span>}
            </div>
          )}

          {c.site.semBoleto ? (
            <EscolherCondicao chave={c.site.chave} valor={nota} emissao={c.site.emissao} inicio={[]} sugestao={null}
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
