"use client";
// Boletos › Conciliação automática com o DDA: anexa o PDF "Boletos Recebidos (DDA)" do Itaú,
// o site casa cada boleto do DDA com os lançados e mostra o que bateu, o que conferir e o que falta lançar.
import { useActionState, useState, useTransition } from "react";
import { corrigirBoleto, importarDda, lancarDoDda, marcarDda, type ResultadoDda } from "@/app/(sistema)/boletos/acoes";
import { EscolherCategoria } from "./EscolherCategoria";
import { categoriaDoDda, type Par, type TituloDda } from "@/lib/dda";
import { brl } from "@/lib/formato";
import { ddmm, proximoDiaUtil } from "@/lib/datas";

const dataHora = (s: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} às ${s.slice(11)}` : "");
const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);
/** Segunda e domingo da semana de hoje (+ `semanas`), no fuso do navegador. */
function semana(semanas: number): [string, string] {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 * semanas);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const fim = new Date(d); fim.setDate(d.getDate() + 6);
  return [iso(d), iso(fim)];
}

/** O que está diferente entre o boleto do banco (DDA) e o do site. Vencimentos que caem no mesmo dia de pagamento não contam. */
function diferencas(p: Par, conferir: boolean): string[] {
  const d: string[] = [];
  if (p.t.vencimento !== p.b.vencimento && proximoDiaUtil(p.t.vencimento) !== proximoDiaUtil(p.b.vencimento))
    d.push(`Vencimento errado: no site ${ddmm(p.b.vencimento)}, no banco ${ddmm(p.t.vencimento)}`);
  if (conferir && /nome/.test(p.motivo)) d.push(`Fornecedor com outro nome: no site “${p.b.fornecedor}”, no banco “${p.t.beneficiario}”`);
  return d;
}

function ItemErrado({ p, erros }: { p: Par; erros: string[] }) {
  const [feito, setFeito] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const vencErrado = erros.some((e) => e.startsWith("Vencimento"));
  const corrigir = () => iniciar(async () => {
    const r = await corrigirBoleto(p.b.id, { fornecedor: p.b.fornecedor, documento: p.b.documento, valor: p.b.valor.toFixed(2).replace(".", ","), vencimento: p.t.vencimento, forma: p.b.forma });
    if (!r.ok) { setErro(r.erro ?? "Não foi possível corrigir."); return; }
    await marcarDda([p.b.id], true);
    setFeito(`Corrigido para ${ddmm(p.t.vencimento)} ✓`);
  });
  const mesmo = () => iniciar(async () => { const r = await marcarDda([p.b.id], true); if (r.ok) setFeito("Conciliado ✓"); else setErro(r.erro ?? "Erro"); });
  return (
    <li className={"dda-it" + (feito ? "" : " errado")}>
      <div className="dda-it-l">
        <b>{p.b.fornecedor}{p.b.documento ? " · " + p.b.documento : ""}</b>
        {erros.map((e) => <small key={e} className="dda-erro">✗ {e}</small>)}
        {erro && <small className="dda-erro">{erro}</small>}
      </div>
      <div className="dda-it-r"><b>{brl(p.t.valor)}</b>
        {feito ? <span className="pill p-ok">{feito}</span> : vencErrado
          ? <button type="button" className="btn" disabled={salvando} onClick={corrigir}>{salvando ? "Corrigindo…" : `Mudar para ${ddmm(p.t.vencimento)}`}</button>
          : <button type="button" className="btn-sec" disabled={salvando} onClick={mesmo}>É o mesmo</button>}
      </div>
    </li>
  );
}

function LancarItem({ t }: { t: TituloDda }) {
  const sug = categoriaDoDda(t);
  const [cat, setCat] = useState(sug);
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const lancar = () => iniciar(async () => {
    const r = await lancarDoDda(t, cat.categoria, cat.conta);
    if (!r.ok) setErro(r.erro ?? "Não foi possível lançar."); else { setFeito(true); setErro(r.aviso ? "Lançado no site, mas a " + r.aviso : ""); }
  });
  return (
    <li className={"dda-it" + (t.proposta ? " proposta" : "")}>
      <div className="dda-it-l">
        <b>{t.beneficiario}</b>
        <small>CNPJ {t.cnpj} · vence {ddmm(t.vencimento)}{t.documento ? " · doc. " + t.documento : ""} · {t.tipo}</small>
        {t.proposta && <small className="dda-alerta">Boleto de proposta: não é cobrança de dívida. Só deve ser pago se a loja contratou o serviço. Na dúvida, não pague.</small>}
        {erro && <small className="dda-erro">{erro}</small>}
      </div>
      <div className="dda-it-r">
        <b>{brl(t.valor)}</b>
        {feito ? <span className="pill p-ok">Lançado</span> : (
          <div className="dda-lancar">
            <EscolherCategoria categoria={cat.categoria} conta={cat.conta} onChange={(categoria, conta) => setCat({ categoria, conta })} />
            <button type="button" className={t.proposta ? "btn-sec" : "btn"} disabled={salvando} onClick={lancar}>{salvando ? "Lançando…" : "Lançar"}</button>
          </div>
        )}
      </div>
    </li>
  );
}

export function ImportarDda({ inicial = null }: { inicial?: ResultadoDda | null }) {
  const [r, acao, lendo] = useActionState<ResultadoDda | null, FormData>(importarDda, inicial);
  const [arquivo, setArquivo] = useState("");
  const [texto, setTexto] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const usar = (s: number) => { const [a, b] = semana(s); setDe(a); setAte(b); };
  const c = r?.ok ? r.c : undefined;
  const errados = c ? [...c.conferir.map((p) => ({ p, erros: diferencas(p, true) })), ...c.conciliados.map((p) => ({ p, erros: diferencas(p, false) }))].filter((x) => x.erros.length) : [];
  const certos = c ? c.conciliados.filter((p) => !diferencas(p, false).length) : [];

  return (
    <div className="card c12 dda-imp">
      <div className="ch"><h2>Conciliação automática com o DDA</h2></div>
      <form action={acao} className="dda-form">
        <p>No Itaú, abra <b>DDA › Boletos recebidos</b>, copie a tabela e cole aqui (ou anexe o PDF). O site compara cada boleto do DDA com os lançados, marca “Consta no DDA” nos que batem e mostra o que falta.</p>
        <div className="dda-periodo">
          <b>1. Período</b>
          <button type="button" className={"btn-sec" + (de && de === semana(0)[0] && ate === semana(0)[1] ? " on" : "")} onClick={() => usar(0)}>Esta semana</button>
          <button type="button" className={"btn-sec" + (de && de === semana(1)[0] && ate === semana(1)[1] ? " on" : "")} onClick={() => usar(1)}>Semana que vem</button>
          <label>de<input type="date" name="de" value={de} onChange={(e) => setDe(e.target.value)} /></label>
          <label>até<input type="date" name="ate" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
          {(de || ate) && <button type="button" className="anx-excluir" onClick={() => { setDe(""); setAte(""); }}>tudo</button>}
        </div>
        <label className="dda-colar"><b>2. Cole a tabela do DDA</b>
          <textarea name="texto" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"Beneficiário\tCPF/CNPJ\tN° doc.\tVencimento\tA pagar…\nBIMBO DO BRASIL LTDA\t35.402.759/0001-85\t531574\t13/12/2026\t1366,39…"} />
        </label>
        <div className="dda-form-l">
          <label className="dda-arq">
            <input type="file" name="pdf" accept="application/pdf,.pdf" onChange={(e) => setArquivo(e.target.files?.[0]?.name ?? "")} />
            <span className="btn-sec">ou escolher PDF</span>
            <small>{arquivo || "Nenhum PDF escolhido"}</small>
          </label>
          <button className="btn" disabled={lendo || (!arquivo && !texto.trim())}>{lendo ? "Conciliando…" : "Conferir com o site"}</button>
        </div>
        {r && !r.ok && <p className="entrada-msg erro">{r.erro}</p>}
        {r?.aviso && <p className="entrada-msg erro">Conciliação feita, mas a {r.aviso}.</p>}
      </form>
      {c && r?.leitura && (
        <div className="dda-res">
          <div className="dda-res-top">
            {r.leitura.emitidoEm ? <>PDF emitido em {dataHora(r.leitura.emitidoEm)}</> : "Tabela colada"} · <b>{r.leitura.qtd} boletos no DDA</b>, total de <b>{brl(r.leitura.total)}</b>
            {c.de && <> · período de {ddmm(c.de)} a {ddmm(c.ate)}</>}
          </div>
          <div className="dda-kpis">
            <div className="ok"><b>{certos.length}</b><span>Certos</span><small>{brl(soma(certos.map((p) => p.t)))}</small></div>
            <div className="bad"><b>{errados.length}</b><span>Com erro no site</span><small>{brl(soma(errados.map((x) => x.p.t)))}</small></div>
            <div className="bad"><b>{c.semLancamento.length}</b><span>No DDA, não lançados</span><small>{brl(soma(c.semLancamento))}</small></div>
            <div className="mute"><b>{c.foraDoDda.length}</b><span>Lançados, fora do DDA</span><small>{brl(soma(c.foraDoDda))}</small></div>
          </div>

          {c.semLancamento.length > 0 && r.guardados !== undefined && (
            <p className="dda-guardados dda-erro">✗ {c.semLancamento.length} {c.semLancamento.length > 1 ? "boletos estão" : "boleto está"} no banco e fora do site ({brl(soma(c.semLancamento))}). {c.semLancamento.length > 1 ? "Eles estão" : "Ele está"} em <a href="#dda-fora">Boletos no banco e fora do site</a>, logo abaixo, para lançar ou comentar.</p>
          )}
          {c.semLancamento.length > 0 && r.guardados === undefined && (
            <section>
              <h3>✗ No banco e não lançados no site ({c.semLancamento.length})</h3>
              <p className="dda-sub">Cobranças que chegaram ao banco e não estão em Boletos. Confira cada uma: se a loja deve, lance aqui mesmo (já entra como “Consta no DDA”).</p>
              <ul className="dda-lista">{c.semLancamento.map((t) => <LancarItem key={t.codigo || t.cnpj + t.valor} t={t} />)}</ul>
            </section>
          )}
          {errados.length > 0 && (
            <section className="dda-errados">
              <h3>✗ Com erro no site ({errados.length})</h3>
              <p className="dda-sub">O boleto está lançado, mas diferente do banco. Toque no botão para corrigir no site (e na planilha de Compras).</p>
              <ul className="dda-lista">{errados.map((x) => <ItemErrado key={x.p.b.id} p={x.p} erros={x.erros} />)}</ul>
            </section>
          )}
          {c.foraDoDda.length > 0 && (
            <section>
              <h3>⚠ Lançados no site e fora do DDA ({c.foraDoDda.length})</h3>
              <p className="dda-sub">Boletos em aberto com vencimento no período que não aparecem no DDA. Motivos comuns: o fornecedor ainda não registrou o boleto, valor ou vencimento diferente, ou foi pago por outra forma.</p>
              <ul className="dda-lista">{c.foraDoDda.map((b) => (
                <li key={b.id} className="dda-it"><div className="dda-it-l"><b>{b.fornecedor}</b><small>{b.documento ? b.documento + " · " : ""}vence {ddmm(b.vencimento)}</small></div><div className="dda-it-r"><b>{brl(b.valor)}</b></div></li>
              ))}</ul>
            </section>
          )}
          {certos.length > 0 && (
            <details>
              <summary>✓ Certos ({certos.length}){r.marcados ? ` · ${r.marcados} marcados agora como “Consta no DDA”` : ""}{r.codigos ? ` · ${r.codigos} receberam o código de barras` : ""}</summary>
              <ul className="dda-lista">{certos.map((p) => (
                <li key={p.b.id} className="dda-it"><div className="dda-it-l"><b>{p.b.fornecedor}</b><small>DDA: {p.t.beneficiario} · vence {ddmm(p.t.vencimento)} · {p.motivo}</small></div><div className="dda-it-r"><b>{brl(p.t.valor)}</b><span className="pill p-ok">Conciliado</span></div></li>
              ))}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
