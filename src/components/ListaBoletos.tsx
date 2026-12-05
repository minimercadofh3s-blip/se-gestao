"use client";
// Lista de boletos com filtros (em aberto, vence hoje, 7 dias, atrasados, pagos) e busca.
import { Fragment, useState, useTransition } from "react";
import { marcarPago } from "@/app/(sistema)/boletos/acoes";
import { brl, soma } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import type { Boleto } from "@/lib/dados";
import { MERCADORIA, mesCurto } from "@/lib/categorias";
import { AnexosBoleto } from "./AnexosBoleto";

const FILTROS = [["aberto", "Em aberto"], ["hoje", "Vence hoje"], ["prox", "Próximos 7 dias"], ["atras", "Atrasados"], ["pago", "Pagos"], ["todos", "Todos"]];
const COR: Record<Boleto["status"], string> = { "Pago": "p-ok", "Atrasado": "p-bad", "Vence hoje": "p-warn", "A vencer": "p-mute" };

export function ListaBoletos({ boletos, hoje, em7dias }: { boletos: Boleto[]; hoje: string; em7dias: string }) {
  const [filtro, setFiltro] = useState("aberto");
  const [busca, setBusca] = useState("");
  const [salvando, iniciar] = useTransition();
  const [emUso, setEmUso] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [categoria, setCategoria] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const categorias = [...new Set(boletos.map((b) => b.categoria))].sort((a, b) => (a === MERCADORIA ? -1 : b === MERCADORIA ? 1 : a.localeCompare(b)));
  const alternar = (b: Boleto) => {
    setEmUso(b.id); setErro("");
    iniciar(async () => {
      const r = await marcarPago(b.id, !b.pago);
      if (!r.ok) setErro(r.erro ?? "Não foi possível salvar.");
      else if (r.aviso) setErro("Salvo no site, mas a " + r.aviso);
      setEmUso(null);
    });
  };
  let l = boletos;
  if (filtro === "aberto") l = l.filter((b) => !b.pago);
  if (filtro === "hoje") l = l.filter((b) => b.status === "Vence hoje");
  if (filtro === "atras") l = l.filter((b) => b.status === "Atrasado");
  if (filtro === "prox") l = l.filter((b) => !b.pago && b.pagarEm > hoje && b.pagarEm <= em7dias);
  if (filtro === "pago") l = l.filter((b) => b.pago);
  if (categoria === "contas") l = l.filter((b) => b.categoria !== MERCADORIA);
  else if (categoria) l = l.filter((b) => b.categoria === categoria);
  const q = busca.trim().toLowerCase();
  if (q) l = l.filter((b) => (b.fornecedor + " " + b.documento + " " + b.conta + " " + b.categoria).toLowerCase().includes(q));

  return (
    <div className="card c12">
      <div className="ch"><h2>Boletos e contas de consumo</h2></div>
      <div className="tools">
        <div className="seg">
          {FILTROS.map(([k, n]) => <button key={k} className={k === filtro ? "on" : ""} onClick={() => setFiltro(k)}>{n}</button>)}
        </div>
        {categorias.length > 1 && (
          <select className="search" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            <option value="contas">Só contas de consumo (sem fornecedor)</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <input className="search" placeholder="Buscar fornecedor, nota ou conta" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
        {erro && <span className="entrada-msg erro">{erro}</span>}
      </div>
      <div className="scroll"><table>
        <thead><tr><th>Pagar em</th><th>Fornecedor / documento</th><th className="hide-s">Forma</th><th className="hide-s">Status</th><th className="n">Valor</th></tr></thead>
        <tbody>
          {l.length ? l.map((b) => {
            const obs = [b.documento, b.vencimento !== b.pagarEm ? "vence " + ddmm(b.vencimento) : "", b.observacao].filter(Boolean).join(" · ");
            const cat = b.categoria !== MERCADORIA ? [b.categoria, b.conta, b.competencia ? "consumo " + mesCurto(b.competencia) : ""].filter(Boolean).join(" · ") : "";
            return (
              <Fragment key={b.id}>
              <tr className={aberto === b.id ? "bol-aberto" : ""}>
                <td><b>{ddmm(b.pagarEm)}</b></td>
                <td>
                  <b>{b.fornecedor}</b>
                  {cat && <span className="s bol-cat">{cat}</span>}
                  <span className="s">{obs}</span>
                  <span className={"pill so-s " + COR[b.status]}>{b.status}</span>
                  <button type="button" className={"bol-clipe" + (b.anexos ? " tem" : "")} onClick={() => setAberto(aberto === b.id ? null : b.id)} aria-expanded={aberto === b.id}>
                    📎 {b.anexos ? b.anexos + (b.anexos > 1 ? " arquivos" : " arquivo") : "anexar"}
                  </button>
                </td>
                <td className="hide-s">{b.forma}</td>
                <td className="hide-s"><span className={"pill " + COR[b.status]}>{b.status}</span></td>
                <td className="n">
                  {brl(b.valor)}
                  <button className={"btn-pagar" + (b.pago ? " feito" : "")} disabled={salvando && emUso === b.id} onClick={() => alternar(b)}>
                    {salvando && emUso === b.id ? "Salvando…" : b.pago ? "Desfazer" : "Marcar pago"}
                  </button>
                </td>
              </tr>
              {aberto === b.id && <tr className="bol-anx"><td colSpan={5}><AnexosBoleto b={b} /></td></tr>}
              </Fragment>
            );
          }) : <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--mute)", padding: 30 }}>{boletos.length ? "Nenhum boleto encontrado." : "Nenhum boleto lançado neste mês."}</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}>{l.length} boletos</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(soma(l.map((b) => b.valor)))}</td></tr></tfoot>
      </table></div>
    </div>
  );
}
