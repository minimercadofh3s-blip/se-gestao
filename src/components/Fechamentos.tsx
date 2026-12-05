// Telas de Fechamento (só o desenho). Os dados vêm prontos de src/app/(sistema)/vendas/fechamentos/page.tsx.
import Link from "next/link";
import { brl, pc } from "@/lib/formato";
import { nomeDoMes, somarMes } from "@/lib/meses";
import { somarDias } from "@/lib/datas";
import type { fechamentoMes, fechamentoSemana, Num } from "@/lib/fechamentos";
import type { Semana } from "@/lib/capacidade";

export function Numeros({ l }: { l: Num[] }) {
  return (
    <div className="card c12"><div className="fch-nums">
      {l.map((n) => (
        <div key={n.rotulo} className="fch-n">
          <span>{n.rotulo}</span><b>{n.valor}</b>
          {n.delta && <small className={n.delta.bom === null ? "" : n.delta.bom ? "bom" : "ruim"}>{n.delta.bom === null ? "=" : n.delta.bom ? "▲" : "▼"} {n.delta.texto}</small>}
          {n.nota && <small>{n.nota}</small>}
        </div>
      ))}
    </div></div>
  );
}

function Lista({ titulo, itens, tipo }: { titulo: string; itens: string[]; tipo: "acerto" | "acao" | "hist" }) {
  if (!itens.length) return null;
  return (
    <div className={"card fch-lista fch-" + tipo + (tipo === "hist" ? " c12" : " c6")}>
      <div className="ch"><h2>{titulo}</h2></div>
      {tipo === "hist" ? <div className="fch-texto">{itens.map((t, i) => <p key={i}>{t}</p>)}</div> : (
        <ol>{itens.map((t, i) => <li key={i}><b>{tipo === "acerto" ? "✓" : i + 1}</b><span>{t}</span></li>)}</ol>
      )}
    </div>
  );
}

function Linhas({ l }: { l: [string, string, string?][] }) {
  return <div className="fch-cx">{l.map(([a, b, c]) => <div key={a} className={c ?? ""}><span>{a}</span><b>{b}</b></div>)}</div>;
}


export function FechamentoSemanaTela({ f, proxima, ini, segAtual, abas }: { f: ReturnType<typeof fechamentoSemana>; proxima: Semana | null; ini: string; segAtual: string; abas: React.ReactNode }) {
  const proxIni = somarDias(ini, 7);
    return (
      <div className="grid">
        {abas}
        <div className="card c12 fch-per">
          <div className="mesnav">
            <Link href={`/vendas/fechamentos?s=${somarDias(ini, -7)}`} scroll={false} aria-label="Semana anterior">‹</Link>
            <b>{f.rotulo}</b>
            {ini < segAtual ? <Link href={`/vendas/fechamentos?s=${proxIni}`} scroll={false} aria-label="Próxima semana">›</Link> : <span className="dis" aria-hidden="true">›</span>}
          </div>
          <span className="sub2">{f.emAndamento ? "Semana em andamento: números até ontem. " : ""}Comparada com {f.rotuloAnt}</span>
        </div>
        <Numeros l={f.numeros} />
        <Lista titulo="✓ O que deu certo" itens={f.acertos} tipo="acerto" />
        <Lista titulo="Ações para a próxima semana" itens={f.acoes} tipo="acao" />
        <Lista titulo="A semana em poucas palavras" itens={f.hist} tipo="hist" />

        {f.capacidade ? (
          <div className={"card c12 fch-cap fch-cap-" + f.capacidade.tom}>
            <div className="ch"><h2>Capacidade de pagamento: previsto × aconteceu</h2></div>
            <Linhas l={[["Previsto no começo da semana", f.capacidade.previsto], ["Aconteceu", f.capacidade.aconteceu]]} />
            <div className="fch-pq">{f.capacidade.porque.map((t, i) => <p key={i}>{i === 0 ? <b>{t}</b> : t}</p>)}</div>
          </div>
        ) : !f.emAndamento && (
          <div className="card c12"><p className="sub2" style={{ padding: "16px 20px" }}>Previsto × aconteceu: esta semana não tem previsão guardada. A partir de agora o Painel guarda a previsão no começo de cada semana, e ela aparece aqui quando a semana fechar.</p></div>
        )}

        <div className="card c12">
          <div className="ch"><h2>Dia a dia</h2><span className="sub2">contra o mesmo dia da semana anterior</span></div>
          <div className="scroll"><table>
            <thead><tr><th>Dia</th><th className="n">Venda</th><th className="n hide-s">Sem. ant.</th><th className="n">Var.</th><th className="n hide-s">Clientes</th><th className="n">Ticket</th><th className="n">Caixa</th></tr></thead>
            <tbody>
              {f.linhas.map((l) => (
                <tr key={l.data}>
                  <td><b>{l.rotulo}</b>{l.melhor ? <span className="fch-tag bom"> ★ melhor</span> : l.pior ? <span className="fch-tag ruim"> ▼ mais fraco</span> : null}</td>
                  <td className="n">{l.venda ? brl(l.venda) : "—"}</td>
                  <td className="n hide-s">{l.ant ? brl(l.ant) : "—"}</td>
                  <td className={"n " + (l.var == null ? "" : l.var >= 0 ? "bom" : "ruim")}>{l.var == null ? "—" : (l.var >= 0 ? "+" : "−") + Math.abs(l.var * 100).toFixed(1).replace(".", ",") + "%"}</td>
                  <td className="n hide-s">{l.cli ?? "—"}</td>
                  <td className="n">{l.ticket ? brl(l.ticket) : "—"}</td>
                  <td className={"n " + (l.caixa != null && l.caixa < -1 ? "ruim" : "")}>{l.caixa == null ? "—" : Math.abs(l.caixa) <= 1 ? "bateu" : (l.caixa > 0 ? "+" : "−") + brl(Math.abs(l.caixa))}</td>
                </tr>
              ))}
              <tr className="tot"><td>Semana</td><td className="n">{brl(f.total.venda)}</td><td className="n hide-s">{brl(f.total.ant)}</td><td className="n">{f.total.ant ? (f.total.venda >= f.total.ant ? "+" : "−") + Math.abs((f.total.venda / f.total.ant - 1) * 100).toFixed(1).replace(".", ",") + "%" : "—"}</td><td className="n hide-s">{f.total.cli ? f.total.cli.toLocaleString("pt-BR") : "—"}</td><td className="n">{f.total.ticket ? brl(f.total.ticket) : "—"}</td><td className="n">{brl(f.total.caixa)}</td></tr>
            </tbody>
          </table></div>
        </div>

        <div className="card c6">
          <div className="ch"><h2>Pagamentos da semana</h2><span className="sub2">{f.pagamentos.qtd} boletos</span></div>
          <Linhas l={[["Previsto", brl(f.pagamentos.previsto)], ["Pago", brl(f.pagamentos.pago), "bom"], ["Em aberto (passou da data)", brl(f.pagamentos.aberto), f.pagamentos.aberto ? "ruim" : ""], ...(f.pagamentos.aVencer ? [["Ainda a vencer", brl(f.pagamentos.aVencer)] as [string, string]] : [])]} />
        </div>
        <div className="card c6">
          <div className="ch"><h2>Compras da semana</h2><span className="sub2">contra o teto</span></div>
          <Linhas l={[["Comprado", brl(f.compras.comprado)], ["Teto (65% da venda da semana anterior)", brl(f.compras.teto)], ["Compras ÷ venda", f.compras.pct != null ? pc(f.compras.pct) : "—", f.compras.pct != null && f.compras.pct > 0.7 ? "ruim" : "bom"]]} />
        </div>

        {proxima && (
          <>
            <h2 className="painel-sec c12">Planejamento da próxima semana · {proxima.rotulo}</h2>
            <div className="card c12"><div className="fch-nums">
              <div className="fch-n"><span>A pagar (comprometido)</span><b>{brl(proxima.comprometido)}</b><small>boletos {brl(proxima.boletos)} + fixas {brl(proxima.fixas)}</small></div>
              <div className="fch-n"><span>Entra no banco</span><b>{brl(proxima.entra)}</b><small>{proxima.estimado ? "pela média de venda" : ""}</small></div>
              <div className="fch-n"><span>{proxima.folga >= 0 ? "Folga" : "Passa do que entra"}</span><b className={proxima.folga >= 0 ? "bom" : "ruim"}>{brl(Math.abs(proxima.folga))}</b></div>
              <div className="fch-n"><span>Menor saldo previsto</span><b>{proxima.menor ? brl(proxima.menor.saldo) : "—"}</b><small>{proxima.menor ? proxima.menor.data.slice(8) + "/" + proxima.menor.data.slice(5, 7) : ""}</small></div>
            </div><p className="cap-f" style={{ margin: "0 20px 18px" }}>{proxima.frase}</p></div>
          </>
        )}
      </div>
    );
  }


export function FechamentoMesTela({ m, mes, mesAtual, abas }: { m: ReturnType<typeof fechamentoMes>; mes: string; mesAtual: string; abas: React.ReactNode }) {
  const ant = somarMes(mes, -1);
  const tom = (v: number, max: number) => { const t = max ? v / max : 0; return t > 0.85 ? "#ea580c" : t > 0.65 ? "#fb923c" : t > 0.45 ? "#fdba74" : t > 0.25 ? "#fed7aa" : t > 0.05 ? "#ffedd5" : "#fff7ed"; };
  return (
    <div className="grid">
      {abas}
      <div className="card c12 fch-per">
        <div className="mesnav">
          <Link href={`/vendas/fechamentos?v=mes&mes=${ant}`} scroll={false} aria-label="Mês anterior">‹</Link>
          <b>{nomeDoMes(mes)}</b>
          {mes < mesAtual ? <Link href={`/vendas/fechamentos?v=mes&mes=${somarMes(mes, 1)}`} scroll={false} aria-label="Próximo mês">›</Link> : <span className="dis" aria-hidden="true">›</span>}
        </div>
        <span className="sub2">{m.periodo}</span>
      </div>
      <Numeros l={m.numeros} />
      <Lista titulo="✓ O que deu certo" itens={m.acertos} tipo="acerto" />
      <Lista titulo={`Plano para ${nomeDoMes(somarMes(mes, 1)).split(" de ")[0].toLowerCase()}`} itens={m.plano} tipo="acao" />

      <div className="card c6">
        <div className="ch"><h2>Metas de {m.nome}</h2><span className="sub2">{m.metaLinhas.length ? `${m.metaLinhas.filter((x) => x.ok).length} de ${m.metaLinhas.length} batidas` : ""}</span></div>
        {m.metaLinhas.length ? (
          <div className="fch-cx">{m.metaLinhas.map((x) => <div key={x.nome}><span><i className={"semf " + (x.ok ? "ok" : "ruim")} />{x.nome} · meta {x.meta}</span><b>{x.atual}</b></div>)}</div>
        ) : <p className="sub2" style={{ padding: "0 20px 16px" }}>Sem metas definidas para este mês.</p>}
        <p style={{ padding: "0 20px 18px", margin: 0 }}><Link className="btn-sec" href={`/vendas/metas?mes=${somarMes(mes, 1)}`}>Metas de {nomeDoMes(somarMes(mes, 1)).split(" de ")[0].toLowerCase()} (sugestão pronta) ›</Link></p>
      </div>

      <div className="card c6">
        <div className="ch"><h2>Resultado e sobra de caixa</h2><span className="sub2">{m.emAndamento ? "até ontem" : "o mês todo"}</span></div>
        {m.sobra ? (
          <>
            <div className="fch-cx">
              <div><span>Venda</span><b>{brl(m.sobra.venda)}</b></div>
              <div><span>− Compras de mercadoria</span><b>{brl(m.sobra.compras)}</b></div>
              <div><span>− Custos fixos</span><b>{brl(m.sobra.fixos)}</b></div>
              <div><span>− Contas variáveis</span><b>{brl(m.sobra.contas)}</b></div>
              <div className="res"><span>= Sobra de caixa</span><b className={m.sobra.valor >= 0 ? "bom" : "ruim"}>{brl(m.sobra.valor)}</b></div>
            </div>
            {m.sobra.porque.length > 0 && <div className="fch-pq" style={{ margin: "0 20px 18px" }}>{m.sobra.porque.map((t, i) => <p key={i}>{i === 0 ? <b>{t}</b> : t}</p>)}</div>}
          </>
        ) : <p className="sub2" style={{ padding: "0 20px 16px" }}>Sem fechamentos de caixa lançados no mês.</p>}
      </div>

      <Lista titulo="A história do mês" itens={m.hist} tipo="hist" />

      {m.calor && (
        <div className="card c8">
          <div className="ch"><h2>Venda por hora · média do mês</h2><span className="sub2">mais escuro = vende mais</span></div>
          <div className="scroll" style={{ padding: "0 20px" }}>
            <div className="calor" style={{ gridTemplateColumns: `34px repeat(${m.calor.linhas[0].horas.length}, minmax(22px,1fr))` }}>
              <span />{m.calor.linhas[0].horas.map((_, i) => <span key={i}>{m.calor!.inicio + i}h</span>)}
              {m.calor.linhas.map((l) => [<span key={l.nome}>{l.nome}</span>, ...l.horas.map((v, i) => <b key={l.nome + i} style={{ background: tom(v, m.calor!.max) }} title={`${l.nome} ${m.calor!.inicio + i}h: ${brl(v)}`} />)])}
            </div>
          </div>
          <p className="sub2" style={{ padding: "8px 20px 16px", margin: 0 }}>{m.calor.pico ? `Pico: ${m.calor.pico}. Mais fraco: ${m.calor.fraca}.` : ""}</p>
        </div>
      )}
      <div className={"card " + (m.calor ? "c4" : "c12")}>
        <div className="ch"><h2>Compras e margem</h2></div>
        <Linhas l={[
          ["Compras ÷ venda", m.compras.cmv != null ? pc(m.compras.cmv) : "—", m.compras.cmv != null && m.compras.cmv > 0.7 ? "ruim" : "bom"],
          ["Produtos com alerta de margem", String(m.compras.alertas), m.compras.alertas ? "atencao" : ""],
          ["Boletos sem baixa no mês", `${m.compras.atrasados} de ${m.compras.boletos}`, m.compras.atrasados ? "ruim" : "bom"],
          ...m.porDiaSemana.filter((d) => d.media).map((d) => [`Média de ${d.nome}`, brl(d.media!) + (d.var != null ? ` (${d.var >= 0 ? "+" : "−"}${Math.abs(d.var * 100).toFixed(0)}%)` : "")] as [string, string]),
        ]} />
      </div>
    </div>
  );
}
