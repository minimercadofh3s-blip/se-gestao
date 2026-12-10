"use client";
// Banco › Fluxo de caixa: tabela do mês (igual à planilha) e formulário do fechamento do dia.
import { FechamentoCaixa } from "./FechamentoCaixa";
import { Fragment, useActionState, useEffect, useMemo, useState } from "react";
import { salvarFechamento, type Resultado } from "@/app/(sistema)/banco/acoes";
import { moverFechamento } from "@/app/(sistema)/banco/acoesFechamento";
import { Pill } from "./ui";
import { brl } from "@/lib/formato";
import { ddmm, ddmmaaaa, somarDias } from "@/lib/datas";
import { conferido, diferenca, lerObservacao, type CampoNotaFluxo, type Fechamento } from "@/lib/fluxo";
import { lerValor } from "@/lib/valor";

export type LinhaFluxo = {
  data: string; previsao: number; f: Fechamento | null;
  /** Boletos com pagamento neste dia (Fluxo de pagamento). */
  fluxoPagamento: number;
  /** Só nos domingos: total de compras da semana (seg a dom), como na planilha. */
  comprasSemana: number | null;
};

const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const sem = (iso: string) => SEM[new Date(iso + "T12:00:00Z").getUTCDay()];
const num = (v: number) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
/** Valor sem "R$", com centavos: 1.234,56 */
const n2 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ler = (t: string) => { const v = t.trim() ? lerValor(t) : 0; return Number.isFinite(v) ? v : 0; };

const VENDAS: [keyof Fechamento, string, string][] = [
  ["dinheiro", "dinheiro", "Dinheiro"], ["debito", "debito", "Débito"], ["credito", "credito", "Crédito"],
  ["alimentacao", "alimentacao", "Alimentação"], ["convenio", "convenio", "Convênio"], ["pix", "pix", "Pix"],
  ["vendaSistema", "venda_sistema", "Venda do sistema"], ["sangria", "sangria", "Sangria"],
];
const SAIDAS: [keyof Fechamento, string, string][] = [
  ["compras", "compras", "Compras realizadas"], ["custoFixo", "custo_fixo", "Custo fixo"], ["contaVariavel", "conta_variavel", "Conta variável"],
];
const CAMPOS = [...VENDAS, ...SAIDAS];

/** Fechamento gravado no dia errado (ex.: o de ontem com a data de hoje): passa para o dia certo, no site e na planilha. */
function MudarDia({ dia, hoje }: { dia: string; hoje: string }) {
  const [para, setPara] = useState(somarDias(dia, -1));
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [fazendo, setFazendo] = useState(false);
  async function mudar() {
    if (!confirm(`Passar o fechamento de ${ddmmaaaa(dia)} para ${ddmmaaaa(para)}? As vendas, a sangria e os comentários mudam de dia, no site e na planilha.`)) return;
    setFazendo(true); setMsg(null);
    const r = await moverFechamento(dia, para).catch(() => ({ ok: false, erro: "Não consegui mudar. Confira a internet.", aviso: undefined }));
    setFazendo(false);
    setMsg(r.ok ? { ok: true, t: `Fechamento passado para ${ddmmaaaa(para)}.` + (r.aviso ? " " + r.aviso + "." : "") } : { ok: false, t: r.erro ?? "Erro." });
  }
  return (
    <div className="c-12 mudar-dia">
      <span>Fechamento de <b>{ddmmaaaa(dia)}</b>. Lançou no dia errado? Passar para</span>
      <input type="date" max={hoje} value={para} onChange={(e) => setPara(e.target.value)} aria-label="Dia certo do fechamento" />
      <button type="button" className="btn-sec" disabled={fazendo || !para || para === dia} onClick={mudar}>{fazendo ? "Mudando…" : "Mudar o dia"}</button>
      {msg && <span className={"entrada-msg " + (msg.ok ? "ok" : "erro")}>{msg.t}</span>}
    </div>
  );
}

function Formulario({ dia, f, hoje, fechar }: { dia: string; f: Fechamento | null; hoje: string; fechar: () => void }) {
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(salvarFechamento, null);
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(CAMPOS.map(([k, n]) => [n, f ? num(f[k] as number) : ""])));
  const [data, setData] = useState(dia);
  useEffect(() => { if (estado?.ok) fechar(); }, [estado, fechar]);
  const obs = lerObservacao(f?.observacao ?? "");

  const conf = ler(v.dinheiro) + ler(v.debito) + ler(v.credito) + ler(v.alimentacao) + ler(v.convenio) + ler(v.pix);
  const dif = Math.round((conf - ler(v.venda_sistema) + ler(v.sangria)) * 100) / 100;

  return (
    <div className="card c12">
      <div className="ch"><h2>{f ? "Corrigir fechamento de " + ddmmaaaa(dia) : "Lançar fechamento do dia"}</h2><button type="button" className="btn-sec" onClick={fechar}>Fechar</button></div>
      <form action={acao} className="form-grade">
        {f?.vendaSistema ? <input type="hidden" name="data" value={dia} /> : <label className="c-4">Data<input name="data" type="date" required max={hoje} value={data} onChange={(e) => setData(e.target.value)} /></label>}
        {f?.vendaSistema ? <MudarDia dia={dia} hoje={hoje} /> : null}
        <div className="c-12 form-sec">Vendas do dia</div>
        {VENDAS.map(([, n, rotulo]) => (
          <label key={n} className="c-4 meia-cel">{rotulo} (R$)
            <input name={n} inputMode="decimal" autoComplete="off" placeholder="0,00" value={v[n]} onChange={(e) => setV((x) => ({ ...x, [n]: e.target.value }))} />
            {obs.notas[n as CampoNotaFluxo] && <small className="ff-nota">{obs.notas[n as CampoNotaFluxo]}</small>}
          </label>
        ))}
        <div className="c-12 form-sec">Compras e contas do dia</div>
        {SAIDAS.map(([, n, rotulo]) => (
          <label key={n} className="c-4 meia-cel">{rotulo} (R$)
            <input name={n} inputMode="decimal" autoComplete="off" placeholder="0,00" value={v[n]} onChange={(e) => setV((x) => ({ ...x, [n]: e.target.value }))} />
            {obs.notas[n as CampoNotaFluxo] && <small className="ff-nota">{obs.notas[n as CampoNotaFluxo]}</small>}
          </label>
        ))}
        <label className="c-8">Observação (pagamentos feitos com dinheiro do caixa, etc.)<input name="observacao" autoComplete="off" defaultValue={obs.livre} placeholder="Opcional" /></label>
        {obs.notas.diferenca && <div className="c-12 ff-nota fx-nota-dif"><b>Diferença:</b> {obs.notas.diferenca}</div>}
        <div className="c-12 fech-res">
          <span>Total conferido <b>{brl(conf)}</b></span>
          <span>Diferença <Pill tipo={dif >= 0 ? "p-ok" : "p-bad"}>{(dif > 0 ? "+" : "") + brl(dif)}</Pill> <small>{dif > 0 ? "sobra" : dif < 0 ? "falta" : ""}</small></span>
        </div>
        <div className="c-12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando} style={{ minHeight: 42, padding: "10px 22px", fontSize: 14 }}>{salvando ? "Salvando…" : "Salvar fechamento"}</button>
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          <span className="sub2">Diferença = total conferido − venda do sistema + sangria.</span>
        </div>
      </form>
    </div>
  );
}

export function FluxoCaixa({ linhas, hoje }: { linhas: LinhaFluxo[]; hoje: string }) {
  const [editando, setEditando] = useState<string | null>(null);
  /** Dia aberto no lançamento guiado (copiando das notinhas). */
  const [guiado, setGuiado] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const tot = useMemo(() => {
    const fs = linhas.flatMap((l) => (l.f ? [l.f] : []));
    const s = (k: keyof Fechamento) => fs.reduce((a, f) => a + (f[k] as number), 0);
    return {
      previsao: linhas.reduce((a, l) => a + l.previsao, 0), fluxo: linhas.reduce((a, l) => a + l.fluxoPagamento, 0),
      compras: s("compras"), custo: s("custoFixo"), conta: s("contaVariavel"),
      venda: s("vendaSistema"), conf: fs.reduce((a, f) => a + conferido(f), 0),
      dif: fs.reduce((a, f) => a + diferenca(f), 0), sangria: s("sangria"), dinheiro: s("dinheiro"), debito: s("debito"),
      credito: s("credito"), alim: s("alimentacao"), conv: s("convenio"), pix: s("pix"),
    };
  }, [linhas]);
  const linhaEditando = linhas.find((l) => l.data === editando);
  const fechar = () => { if (editando) { setAviso("Fechamento salvo."); setTimeout(() => setAviso(""), 4000); } setEditando(null); };

  return (
    <>
      {guiado ? (
        <FechamentoCaixa key={guiado} hoje={hoje} dia={guiado} fechar={() => { setGuiado(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      ) : editando ? (
        <Formulario key={editando} dia={editando} f={linhaEditando?.f ?? null} hoje={hoje} fechar={fechar} />
      ) : (
        <div className="c12" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button className="btn" style={{ minHeight: 42, padding: "10px 18px", fontSize: 14 }} onClick={() => setGuiado(somarDias(hoje, -1))}>+ Lançar fechamento de ontem ({ddmm(somarDias(hoje, -1))})</button>
          {aviso && <span className="pill p-ok">{aviso}</span>}
        </div>
      )}
      <div className="card c12">
        <div className="ch"><h2>Fechamento diário</h2><span className="sub2">Valores em R$ · toque num dia para lançar ou corrigir</span></div>
        <div className="scroll"><table className="fluxo">
          <thead><tr>
            <th>Dia</th><th className="n hide-s">Previsão venda</th><th className="n hide-col">Fluxo pagamento</th><th className="n hide-col">Compras</th>
            <th className="n hide-col">Custo fixo</th><th className="n hide-col">Conta variável</th><th className="n hide-col">Dinheiro</th><th className="n hide-col">Débito</th>
            <th className="n hide-col">Crédito</th><th className="n hide-col">Alimentação</th><th className="n hide-col">Convênio</th><th className="n hide-col">Pix</th>
            <th className="n hide-s">Total conferido</th><th className="n">Venda sistema</th><th className="n hide-col">Sangria</th><th className="n">Diferença</th>
          </tr></thead>
          <tbody>
            {linhas.map(({ data, previsao, f, fluxoPagamento, comprasSemana }) => {
              const futuro = data > hoje;
              const d = f ? diferenca(f) : 0;
              // Comentário de cada valor (nota da planilha): cantinho laranja e aparece ao passar o mouse.
              const obs = lerObservacao(f?.observacao ?? "");
              const nota = (k: CampoNotaFluxo, cls: string) => (obs.notas[k] ? { className: cls + " nota", title: obs.notas[k] } : { className: cls });
              const v = (x: number | undefined) => (f && x ? n2(x) : "");
              const det: [string, number][] = ([
                ["Previsão", previsao], ["Pagamentos", sem(data) === "Dom" ? 0 : fluxoPagamento], ["Compras", comprasSemana ?? f?.compras ?? 0],
                ["Custo fixo", f?.custoFixo ?? 0], ["Conta var.", f?.contaVariavel ?? 0], ["Dinheiro", f?.dinheiro ?? 0], ["Débito", f?.debito ?? 0],
                ["Crédito", f?.credito ?? 0], ["Alim.", f?.alimentacao ?? 0], ["Convênio", f?.convenio ?? 0], ["Pix", f?.pix ?? 0],
                ["Conferido", f ? conferido(f) : 0], ["Sangria", f?.sangria ?? 0],
              ] as [string, number][]).filter((x) => x[1]);
              const cls = (futuro ? "futuro " : "") + (data === hoje ? "hoje " : "") + (!futuro ? "clicavel" : "");
              // Dia sem venda lançada abre o lançamento guiado; dia já fechado abre a correção.
              const abrir = futuro ? undefined : () => { if (f?.vendaSistema) { setGuiado(null); setEditando(data); } else { setEditando(null); setGuiado(data); } window.scrollTo({ top: 0, behavior: "smooth" }); };
              return (
                <Fragment key={data}>
                <tr className={cls} onClick={abrir}>
                  <td {...(obs.livre ? { className: "nota", title: obs.livre } : {})}><b>{ddmm(data)}</b><span className="s">{sem(data)}</span></td>
                  <td className="n hide-s">{n2(previsao)}</td>
                  <td className="n hide-col">{sem(data) === "Dom" ? "—" : n2(fluxoPagamento)}</td>
                  <td className="n hide-col">{comprasSemana !== null ? <span className="semana" title="Total de compras da semana">{n2(comprasSemana)}</span> : v(f?.compras)}</td>
                  <td {...nota("custo_fixo", "n hide-col")}>{v(f?.custoFixo)}</td>
                  <td {...nota("conta_variavel", "n hide-col")}>{v(f?.contaVariavel)}</td>
                  <td {...nota("dinheiro", "n hide-col")}>{v(f?.dinheiro)}</td>
                  <td {...nota("debito", "n hide-col")}>{v(f?.debito)}</td>
                  <td {...nota("credito", "n hide-col")}>{v(f?.credito)}</td>
                  <td {...nota("alimentacao", "n hide-col")}>{v(f?.alimentacao)}</td>
                  <td {...nota("convenio", "n hide-col")}>{v(f?.convenio)}</td>
                  <td {...nota("pix", "n hide-col")}>{v(f?.pix)}</td>
                  <td className="n hide-s">{f ? n2(conferido(f)) : ""}</td>
                  <td {...nota("venda_sistema", "n")}>{f && f.vendaSistema ? n2(f.vendaSistema) : futuro ? <span className="mute">—</span> : <span className="lancar">lançar</span>}</td>
                  <td {...nota("sangria", "n hide-col")}>{v(f?.sangria)}</td>
                  <td {...nota("diferenca", "n")}>{f && f.vendaSistema ? <Pill tipo={d >= 0 ? "p-ok" : "p-bad"}>{(d > 0 ? "+" : "") + n2(d)}</Pill> : ""}</td>
                </tr>
                {det.length > 0 && (
                  <tr className={"det " + cls} onClick={abrir}>
                    <td colSpan={16}>{det.map(([r, x]) => <span key={r}>{r} <b>{n2(x)}</b></span>)}</td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot><tr>
            <td><b>Total</b></td><td className="n hide-s">{n2(tot.previsao)}</td><td className="n hide-col">{n2(tot.fluxo)}</td><td className="n hide-col">{n2(tot.compras)}</td>
            <td className="n hide-col">{n2(tot.custo)}</td><td className="n hide-col">{n2(tot.conta)}</td><td className="n hide-col">{n2(tot.dinheiro)}</td>
            <td className="n hide-col">{n2(tot.debito)}</td><td className="n hide-col">{n2(tot.credito)}</td><td className="n hide-col">{n2(tot.alim)}</td>
            <td className="n hide-col">{n2(tot.conv)}</td><td className="n hide-col">{n2(tot.pix)}</td><td className="n hide-s">{n2(tot.conf)}</td>
            <td className="n">{n2(tot.venda)}</td><td className="n hide-col">{n2(tot.sangria)}</td><td className="n">{(tot.dif > 0 ? "+" : "") + n2(tot.dif)}</td>
          </tr>
          <tr className="det"><td colSpan={16}>
            {([["Previsão", tot.previsao], ["Pagamentos", tot.fluxo], ["Compras", tot.compras], ["Custo fixo", tot.custo], ["Conta var.", tot.conta], ["Dinheiro", tot.dinheiro], ["Débito", tot.debito], ["Crédito", tot.credito], ["Alim.", tot.alim], ["Convênio", tot.conv], ["Pix", tot.pix], ["Conferido", tot.conf], ["Sangria", tot.sangria]] as [string, number][]).filter((x) => x[1]).map(([r, x]) => <span key={r}>{r} <b>{n2(x)}</b></span>)}
          </td></tr></tfoot>
        </table></div>
      </div>
    </>
  );
}
