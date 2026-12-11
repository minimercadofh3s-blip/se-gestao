"use client";
// Lista de boletos com filtros (em aberto, vence hoje, 7 dias, atrasados, pagos) e busca.
import { JurosEmprestimo } from "./JurosEmprestimo";
import { ehEmprestimo, jurosDaObs } from "@/lib/dreContas";
import { Fragment, useState, useTransition } from "react";
import { marcarDda, marcarPago, marcarPagoVarios } from "@/app/(sistema)/boletos/acoes";
import { brl, soma } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import type { Boleto } from "@/lib/dados";
import { MERCADORIA, mesCurto } from "@/lib/categorias";
import { AnexosBoleto } from "./AnexosBoleto";
import { CodigoBoleto } from "./CodigoBoleto";

const FILTROS = [["aberto", "Em aberto"], ["hoje", "Vence hoje"], ["prox", "Próximos 7 dias"], ["atras", "Atrasados"], ["pago", "Pagos"], ["semdda", "Pendentes no DDA"], ["todos", "Todos"]];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const diaSem = (iso: string) => SEMANA[new Date(iso + "T12:00:00Z").getUTCDay()];
/** Só boleto bancário aparece no DDA (Pix, sangria e dinheiro não). */
const vaiNoDda = (b: Boleto) => b.forma === "Boleto";
const COR: Record<Boleto["status"], string> = { "Pago": "p-ok", "Atrasado": "p-bad", "Vence hoje": "p-warn", "A vencer": "p-mute" };

export function ListaBoletos({ boletos, hoje, em7dias, buscaInicial = "" }: { boletos: Boleto[]; hoje: string; em7dias: string; buscaInicial?: string }) {
  // Vindo da busca geral (lupa do cabeçalho): já abre em "Todos" com o nome buscado
  const [filtro, setFiltro] = useState(buscaInicial ? "todos" : "aberto");
  const [busca, setBusca] = useState(buscaInicial);
  const [salvando, iniciar] = useTransition();
  const [emUso, setEmUso] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [categoria, setCategoria] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [dias, setDias] = useState<string[]>([]); // dias marcados para somar
  const [sel, setSel] = useState<string[]>([]); // boletos marcados na caixinha
  const [okMsg, setOkMsg] = useState("");
  // Conferência do DDA: o que foi tocado agora vale na hora, antes de a página recarregar
  const [ddaLocal, setDdaLocal] = useState<Record<string, boolean>>({});
  const temDda = (b: Boleto) => (b.id in ddaLocal ? ddaLocal[b.id] : !!b.dda);
  const gravarDda = (ids: string[], achado: boolean, depois?: () => void) => {
    const antes = { ...ddaLocal };
    setDdaLocal((x) => ({ ...x, ...Object.fromEntries(ids.map((id) => [id, achado])) }));
    setErro(""); setOkMsg("");
    iniciar(async () => {
      const r = await marcarDda(ids, achado);
      if (!r.ok) { setDdaLocal(antes); setErro(r.erro ?? "Não foi possível salvar."); return; }
      depois?.();
    });
  };
  const marcarSel = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const marcarDia = (d: string) => setDias((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()));
  const categorias = [...new Set(boletos.map((b) => b.categoria))].sort((a, b) => (a === MERCADORIA ? -1 : b === MERCADORIA ? 1 : a.localeCompare(b)));
  const alternar = (b: Boleto) => {
    setEmUso(b.id); setErro("");
    iniciar(async () => {
      const r = await marcarPago(b.id, b.baixaExtrato ? true : !b.pago); // baixa pelo extrato: confirma o pago
      if (!r.ok) setErro(r.erro ?? "Não foi possível salvar.");
      else if (r.aviso) setErro("Salvo no site, mas a " + r.aviso);
      setEmUso(null);
    });
  };
  let l = [...boletos].sort((a, b) => a.pagarEm.localeCompare(b.pagarEm)); // agrupa pelo dia de pagar (mantém a ordem de dentro)
  if (filtro === "aberto") l = l.filter((b) => !b.pago);
  if (filtro === "hoje") l = l.filter((b) => b.status === "Vence hoje");
  if (filtro === "atras") l = l.filter((b) => b.status === "Atrasado");
  if (filtro === "prox") l = l.filter((b) => !b.pago && b.pagarEm > hoje && b.pagarEm <= em7dias);
  if (filtro === "pago") l = l.filter((b) => b.pago);
  if (filtro === "semdda") l = l.filter((b) => !b.pago && vaiNoDda(b) && !temDda(b));
  if (categoria === "contas") l = l.filter((b) => b.categoria !== MERCADORIA);
  else if (categoria) l = l.filter((b) => b.categoria === categoria);
  const q = busca.trim().toLowerCase();
  if (q) l = l.filter((b) => (b.fornecedor + " " + b.documento + " " + b.conta + " " + b.categoria + " " + b.observacao).toLowerCase().includes(q));
  // Subtotal por dia de pagamento (com os filtros acima). Marcar dias filtra a lista e soma só eles.
  const porDia = new Map<string, { qtd: number; valor: number; np: number }>();
  for (const b of l) { const t = porDia.get(b.pagarEm) ?? { qtd: 0, valor: 0, np: 0 }; t.qtd++; t.valor += b.valor; if (b.naoPrevisto) t.np += b.valor; porDia.set(b.pagarEm, t); }
  const listaDias = [...porDia.keys()].sort();
  const marcados = dias.filter((d) => porDia.has(d));
  if (marcados.length) l = l.filter((b) => marcados.includes(b.pagarEm));
  // Seleção por caixinha: vale para o que está na tela (filtro, categoria, busca e dias)
  const visiveis = new Set(l.map((b) => b.id));
  const selVis = l.filter((b) => sel.includes(b.id));
  const todosSel = l.length > 0 && selVis.length === l.length;
  const algunsSel = selVis.length > 0 && !todosSel;
  const marcarTodos = () => setSel(todosSel ? sel.filter((id) => !visiveis.has(id)) : [...new Set([...sel, ...l.map((b) => b.id)])]);
  const qtdSelPagos = selVis.filter((b) => b.pago && !b.baixaExtrato).length;
  const emLote = (pago: boolean) => {
    const ids = selVis.map((b) => b.id);
    setEmUso("lote"); setErro(""); setOkMsg("");
    iniciar(async () => {
      const r = await marcarPagoVarios(ids, pago);
      if (!r.ok) setErro(r.erro ?? "Não foi possível salvar.");
      else {
        setOkMsg((r.feitos ?? ids.length) + ((r.feitos ?? ids.length) > 1 ? " boletos marcados como " : " boleto marcado como ") + (pago ? "pago." : "não pago."));
        if (r.aviso) setErro("Salvo no site, mas a " + r.aviso);
        setSel([]);
      }
      setEmUso(null);
    });
  };
  const ddaLote = (achado: boolean) => {
    const ids = selVis.filter((b) => vaiNoDda(b)).map((b) => b.id);
    if (!ids.length) { setErro("Nenhum dos selecionados é boleto bancário. O DDA lista apenas boletos."); return; }
    gravarDda(ids, achado, () => { setOkMsg(ids.length + (ids.length > 1 ? " boletos " : " boleto ") + (achado ? "conciliado(s) com o DDA." : "voltou(aram) para pendente no DDA.")); setSel([]); });
  };
  // Resumo da conferência: boletos em aberto da lista na tela (com os dias marcados, se houver)
  const confere = (filtro === "semdda" ? boletos.filter((b) => !b.pago && vaiNoDda(b) && (!marcados.length || marcados.includes(b.pagarEm))) : l.filter((b) => !b.pago && vaiNoDda(b)));
  const achados = confere.filter(temDda);
  const faltam = confere.filter((b) => !temDda(b));
  const somaMarcados = marcados.reduce((s, d) => s + (porDia.get(d)?.valor ?? 0), 0);
  const qtdMarcados = marcados.reduce((s, d) => s + (porDia.get(d)?.qtd ?? 0), 0);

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
        {okMsg && <span className="entrada-msg ok">{okMsg}</span>}
      </div>
      {listaDias.length > 1 && (
        <div className="bol-dias">
          <div className="bol-dias-tit">Toque nos dias para somar os boletos</div>
          <div className="bol-dias-lista">
            {listaDias.map((d) => {
              const t = porDia.get(d)!;
              return (
                <button key={d} type="button" className={"bol-dia" + (marcados.includes(d) ? " on" : "")} onClick={() => marcarDia(d)} aria-pressed={marcados.includes(d)}>
                  <span>{diaSem(d)} {ddmm(d)}</span>
                  <b>{brl(t.valor)}</b>
                  <small>{t.qtd} {t.qtd > 1 ? "boletos" : "boleto"}</small>
                </button>
              );
            })}
          </div>
          {marcados.length > 0 && (
            <div className="bol-soma">
              <div>
                <span>{marcados.map(ddmm).join(" + ")}</span>
                <b>{brl(somaMarcados)}</b>
                <small>{qtdMarcados} {qtdMarcados > 1 ? "boletos" : "boleto"} em {marcados.length} {marcados.length > 1 ? "dias" : "dia"}</small>
              </div>
              <button type="button" className="btn-sec" onClick={() => setDias([])}>Limpar</button>
            </div>
          )}
        </div>
      )}
      {filtro !== "pago" && confere.length > 0 && (
        <div className={"dda-conf" + (faltam.length ? "" : " ok")}>
          <div className="dda-conf-txt">
            <b>Conciliação com o DDA: {achados.length} de {confere.length} {confere.length > 1 ? "boletos conciliados" : "boleto conciliado"}</b>
            <small>{faltam.length ? `${faltam.length} ${faltam.length > 1 ? "boletos pendentes" : "boleto pendente"}, total de ${brl(soma(faltam.map((b) => b.valor)))}. ` : "Todos os boletos da lista constam no DDA. "}Confira a lista do DDA no app do Itaú e marque cada boleto localizado. Os pendentes precisam de verificação: boleto ainda não emitido, valor ou vencimento divergente, ou pagamento por outra forma.</small>
          </div>
          {faltam.length > 0 && filtro !== "semdda" && <button type="button" className="btn-sec" onClick={() => setFiltro("semdda")}>Exibir pendentes</button>}
          {filtro === "semdda" && <button type="button" className="btn-sec" onClick={() => setFiltro("aberto")}>Exibir todos em aberto</button>}
        </div>
      )}
      <div className="bol-todos">
        <button type="button" className="btn-sec" onClick={marcarTodos} disabled={!l.length}>
          {todosSel ? "Desmarcar todos" : "Selecionar todos (" + l.length + ")"}
        </button>
        <small>Ou marque a caixinha de cada boleto. Vale para a lista que está na tela: troque o filtro (Todos, Pagos, Em aberto…) para escolher.</small>
      </div>
      <div className="scroll"><table>
        <thead><tr><th><label className="bol-chk" title={todosSel ? "Desmarcar todos" : "Selecionar todos da lista"}><input type="checkbox" checked={todosSel} ref={(el) => { if (el) el.indeterminate = algunsSel; }} onChange={marcarTodos} disabled={!l.length} aria-label="Selecionar todos os boletos da lista" /><span>Pagar em</span></label></th><th>Fornecedor / documento</th><th className="hide-s">Forma</th><th className="hide-s">Status</th><th className="n">Valor</th></tr></thead>
        <tbody>
          {l.length ? l.map((b, i) => {
            const novoDia = listaDias.length > 1 && (i === 0 || l[i - 1].pagarEm !== b.pagarEm);
            const td = porDia.get(b.pagarEm);
            const obs = [b.documento, b.vencimento !== b.pagarEm ? "vence " + ddmm(b.vencimento) : "", b.observacao.replace(/^n[ãa]o previsto( · )?/i, "")].filter(Boolean).join(" · ");
            const cat = b.categoria !== MERCADORIA ? [b.categoria, b.conta, b.competencia ? "consumo " + mesCurto(b.competencia) : ""].filter(Boolean).join(" · ") : "";
            return (
              <Fragment key={b.id}>
              {novoDia && td && (
                <tr className="bol-sub"><td colSpan={2}>{diaSem(b.pagarEm)} {ddmm(b.pagarEm)} · {td.qtd} {td.qtd > 1 ? "boletos" : "boleto"}{td.np > 0 && <span className="np-dia"> · programado {brl(td.valor - td.np)} · não previsto {brl(td.np)}</span>}</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(td.valor)}</td></tr>
              )}
              <tr className={(aberto === b.id ? "bol-aberto" : "") + (sel.includes(b.id) ? " bol-sel" : "")}>
                <td><label className="bol-chk"><input type="checkbox" checked={sel.includes(b.id)} onChange={() => marcarSel(b.id)} aria-label={"Selecionar " + b.fornecedor + " " + brl(b.valor)} /><b>{ddmm(b.pagarEm)}</b></label></td>
                <td>
                  <b>{b.fornecedor}</b>
                  {b.naoPrevisto && <span className="pill p-warn np-pill" title="Pago na hora, sem estar programado">Não previsto</span>}
                  {cat && <span className="s bol-cat">{cat}</span>}
                  <span className="s">{obs}</span>
                  <span className={"pill so-s " + COR[b.status]}>{b.status}</span>
                  <button type="button" className={"bol-clipe" + (b.anexos ? " tem" : "")} onClick={() => setAberto(aberto === b.id ? null : b.id)} aria-expanded={aberto === b.id}>
                    ✏️ corrigir · 📎 {b.anexos ? b.anexos + (b.anexos > 1 ? " arquivos" : " arquivo") : "anexar"}
                  </button>
                  {ehEmprestimo(b.conta) && <JurosEmprestimo id={b.id} valor={b.valor} juros={jurosDaObs(b.observacao)} />}
                  <CodigoBoleto key={b.id + (b.codigoBarras ?? "")} id={b.id} codigo={b.codigoBarras} podeIncluir={!b.pago && b.forma === "Boleto"} />
                  {vaiNoDda(b) && (!b.pago || temDda(b)) && (
                    <button type="button" className={"dda-btn" + (temDda(b) ? " on" : "")} onClick={() => gravarDda([b.id], !temDda(b))} aria-pressed={temDda(b)} title={temDda(b) ? "Consta no DDA (toque para desfazer)" : "Marque quando localizar este boleto no DDA do banco"}>
                      {temDda(b) ? "✓ Consta no DDA" : "DDA pendente"}
                    </button>
                  )}
                </td>
                <td className="hide-s">{b.forma}</td>
                <td className="hide-s"><span className={"pill " + COR[b.status]}>{b.status}</span></td>
                <td className="n">
                  {brl(b.valor)}
                  <button className={"btn-pagar" + (b.pago ? " feito" : "")} disabled={salvando && emUso === b.id} onClick={() => alternar(b)}>
                    {salvando && emUso === b.id ? "Salvando…" : b.baixaExtrato ? "Confirmar pago" : b.pago ? "Desfazer" : "Marcar pago"}
                  </button>
                </td>
              </tr>
              {aberto === b.id && <tr className="bol-anx"><td colSpan={5}><AnexosBoleto b={b} /></td></tr>}
              </Fragment>
            );
          }) : <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--mute)", padding: 30 }}>{filtro === "semdda" && boletos.length ? "Todos os boletos em aberto estão conciliados com o DDA. ✓" : boletos.length ? "Nenhum boleto encontrado." : "Nenhum boleto lançado neste mês."}</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}>{l.length} boletos{marcados.length ? " nos dias marcados" : ""}</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(soma(l.map((b) => b.valor)))}</td></tr></tfoot>
      </table></div>
      {selVis.length > 0 && (
        <div className="bol-lote" role="region" aria-label="Boletos selecionados">
          <div className="bol-lote-info">
            <b>{brl(soma(selVis.map((b) => b.valor)))}</b>
            <small>{selVis.length} {selVis.length > 1 ? "boletos selecionados" : "boleto selecionado"}{qtdSelPagos ? " · " + qtdSelPagos + " já pago" + (qtdSelPagos > 1 ? "s" : "") : ""}</small>
          </div>
          <div className="bol-lote-btns">
            <button type="button" className="btn" disabled={salvando && emUso === "lote"} onClick={() => emLote(true)}>{salvando && emUso === "lote" ? "Salvando…" : "Marcar como pago"}</button>
            <button type="button" className="btn-sec" disabled={salvando && emUso === "lote"} onClick={() => emLote(false)}>Marcar como não pago</button>
            <button type="button" className="btn-sec" disabled={salvando} onClick={() => ddaLote(true)}>✓ Conciliar com DDA</button>
            <button type="button" className="btn-sec" disabled={salvando} onClick={() => ddaLote(false)}>Desfazer conciliação</button>
            <button type="button" className="bol-lote-x" onClick={() => setSel([])} aria-label="Limpar seleção">Limpar</button>
          </div>
        </div>
      )}
    </div>
  );
}
