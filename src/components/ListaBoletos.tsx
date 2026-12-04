"use client";
// Lista de boletos com filtros (em aberto, vence hoje, 7 dias, atrasados, pagos) e busca.
import { useState } from "react";
import { brl, dd, soma } from "@/lib/formato";
import { contas, hoje, atrasados, proximos, statusConta } from "@/lib/dados-exemplo";

const FILTROS = [["aberto", "Em aberto"], ["hoje", "Vence hoje"], ["prox", "Próximos 7 dias"], ["atras", "Atrasados"], ["pago", "Pagos"], ["todos", "Todos"]];

export function ListaBoletos() {
  const [filtro, setFiltro] = useState("aberto");
  const [busca, setBusca] = useState("");
  let l = contas;
  if (filtro === "aberto") l = l.filter((c) => !c[5]);
  if (filtro === "hoje") l = hoje;
  if (filtro === "atras") l = atrasados;
  if (filtro === "prox") l = proximos;
  if (filtro === "pago") l = l.filter((c) => c[5]);
  const q = busca.trim().toLowerCase();
  if (q) l = l.filter((c) => (c[1] + " " + c[2]).toLowerCase().includes(q));

  return (
    <div className="card c12">
      <div className="ch"><h2>Lista de boletos</h2></div>
      <div className="tools">
        <div className="seg">
          {FILTROS.map(([k, n]) => <button key={k} className={k === filtro ? "on" : ""} onClick={() => setFiltro(k)}>{n}</button>)}
        </div>
        <input className="search" placeholder="Buscar fornecedor ou nota" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
      </div>
      <div className="scroll"><table>
        <thead><tr><th>Pagar em</th><th>Fornecedor / documento</th><th className="hide-s">Forma</th><th className="hide-s">Status</th><th className="n">Valor</th></tr></thead>
        <tbody>
          {l.length ? l.map((c, i) => {
            const s = statusConta(c);
            return (
              <tr key={i}>
                <td><b>{dd(c[0])}</b></td>
                <td><b>{c[1]}</b><span className="s">{c[2]}{c[6] ? " · " + c[6] : ""}</span><span className={"pill so-s " + s[1]}>{s[0]}</span></td>
                <td className="hide-s">{c[4]}</td>
                <td className="hide-s"><span className={"pill " + s[1]}>{s[0]}</span></td>
                <td className="n">{brl(c[3])}</td>
              </tr>
            );
          }) : <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--mute)", padding: 30 }}>Nenhum boleto encontrado.</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}>{l.length} boletos</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(soma(l.map((c) => c[3])))}</td></tr></tfoot>
      </table></div>
    </div>
  );
}
