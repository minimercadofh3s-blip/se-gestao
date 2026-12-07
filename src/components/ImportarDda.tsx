"use client";
// Boletos › Conciliação automática com o DDA: anexa o PDF "Boletos Recebidos (DDA)" do Itaú,
// o site casa cada boleto do DDA com os lançados e mostra o que bateu, o que conferir e o que falta lançar.
import { useActionState, useState, useTransition } from "react";
import { importarDda, lancarDoDda, marcarDda, type ResultadoDda } from "@/app/(sistema)/boletos/acoes";
import { CATEGORIAS } from "@/lib/categorias";
import { categoriaDoDda, type TituloDda } from "@/lib/dda";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";

const dataHora = (s: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} às ${s.slice(11)}` : "");
const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);

function LancarItem({ t }: { t: TituloDda }) {
  const sug = categoriaDoDda(t);
  const [cat, setCat] = useState(sug.categoria);
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const lancar = () => iniciar(async () => {
    const r = await lancarDoDda(t, cat, cat === sug.categoria ? sug.conta : "");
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
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={"Categoria de " + t.beneficiario}>
              {CATEGORIAS.map(([c]) => <option key={c} value={c}>{c}</option>)}
            </select>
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
  const [confirmados, setConfirmados] = useState<string[]>([]);
  const [salvando, iniciar] = useTransition();
  const c = r?.ok ? r.c : undefined;
  const confirmar = (id: string) => iniciar(async () => { const x = await marcarDda([id], true); if (x.ok) setConfirmados((l) => [...l, id]); });

  return (
    <div className="card c12 dda-imp">
      <div className="ch"><h2>Conciliação automática com o DDA</h2></div>
      <form action={acao} className="dda-form">
        <p>No app do Itaú, abra <b>DDA › Boletos recebidos</b>, gere o PDF e anexe aqui. O site compara cada boleto do DDA com os lançados e marca “Consta no DDA” nos que batem.</p>
        <div className="dda-form-l">
          <label className="dda-arq">
            <input type="file" name="pdf" accept="application/pdf,.pdf" required onChange={(e) => setArquivo(e.target.files?.[0]?.name ?? "")} />
            <span className="btn-sec">Escolher PDF</span>
            <small>{arquivo || "Nenhum arquivo escolhido"}</small>
          </label>
          <button className="btn" disabled={lendo || !arquivo}>{lendo ? "Conciliando…" : "Importar PDF do DDA"}</button>
        </div>
        {r && !r.ok && <p className="entrada-msg erro">{r.erro}</p>}
        {r?.aviso && <p className="entrada-msg erro">Conciliação feita, mas a {r.aviso}.</p>}
      </form>
      {c && r?.leitura && (
        <div className="dda-res">
          <div className="dda-res-top">
            PDF emitido em {dataHora(r.leitura.emitidoEm)} · <b>{r.leitura.qtd} boletos no DDA</b>, total de <b>{brl(r.leitura.total)}</b>
            {c.de && <> · vencimentos de {ddmm(c.de)} a {ddmm(c.ate)}</>}
          </div>
          <div className="dda-kpis">
            <div className="ok"><b>{c.conciliados.length}</b><span>Conciliados</span><small>{brl(soma(c.conciliados.map((p) => p.t)))}</small></div>
            <div className="warn"><b>{c.conferir.length}</b><span>Para conferir</span><small>{brl(soma(c.conferir.map((p) => p.t)))}</small></div>
            <div className="bad"><b>{c.semLancamento.length}</b><span>No DDA, não lançados</span><small>{brl(soma(c.semLancamento))}</small></div>
            <div className="mute"><b>{c.foraDoDda.length}</b><span>Lançados, fora do DDA</span><small>{brl(soma(c.foraDoDda))}</small></div>
          </div>

          {c.semLancamento.length > 0 && r.guardados !== undefined && (
            <p className="dda-guardados">{c.semLancamento.length} {c.semLancamento.length > 1 ? "boletos estão" : "boleto está"} no banco e fora do site ({brl(soma(c.semLancamento))}). {c.semLancamento.length > 1 ? "Eles estão" : "Ele está"} em <a href="#dda-fora">Boletos no banco e fora do site</a>, logo abaixo, para lançar ou comentar.</p>
          )}
          {c.semLancamento.length > 0 && r.guardados === undefined && (
            <section>
              <h3>No DDA e não lançados no site</h3>
              <p className="dda-sub">Cobranças que chegaram ao banco e não estão em Boletos. Confira cada uma: se a loja deve, lance aqui mesmo (já entra como “Consta no DDA”).</p>
              <ul className="dda-lista">{c.semLancamento.map((t) => <LancarItem key={t.codigo || t.cnpj + t.valor} t={t} />)}</ul>
            </section>
          )}
          {c.conferir.length > 0 && (
            <section>
              <h3>Para conferir</h3>
              <p className="dda-sub">O valor bate com um boleto lançado, mas o fornecedor ou o vencimento não. Confirme se é o mesmo boleto.</p>
              <ul className="dda-lista">{c.conferir.map((p) => (
                <li key={p.b.id} className="dda-it">
                  <div className="dda-it-l"><b>DDA: {p.t.beneficiario}</b><small>vence {ddmm(p.t.vencimento)} · {p.motivo}</small><small>Site: {p.b.fornecedor} {p.b.documento} · vence {ddmm(p.b.vencimento)}</small></div>
                  <div className="dda-it-r"><b>{brl(p.t.valor)}</b>{confirmados.includes(p.b.id) ? <span className="pill p-ok">Conciliado</span> : <button type="button" className="btn-sec" disabled={salvando} onClick={() => confirmar(p.b.id)}>É o mesmo</button>}</div>
                </li>
              ))}</ul>
            </section>
          )}
          {c.foraDoDda.length > 0 && (
            <section>
              <h3>Lançados no site e fora do DDA</h3>
              <p className="dda-sub">Boletos em aberto com vencimento no período do PDF que não aparecem no DDA. Motivos comuns: o fornecedor ainda não registrou o boleto, valor ou vencimento diferente, ou foi pago por outra forma.</p>
              <ul className="dda-lista">{c.foraDoDda.map((b) => (
                <li key={b.id} className="dda-it"><div className="dda-it-l"><b>{b.fornecedor}</b><small>{b.documento ? b.documento + " · " : ""}vence {ddmm(b.vencimento)}</small></div><div className="dda-it-r"><b>{brl(b.valor)}</b></div></li>
              ))}</ul>
            </section>
          )}
          {c.conciliados.length > 0 && (
            <details>
              <summary>Conciliados ({c.conciliados.length}){r.marcados ? ` · ${r.marcados} marcados agora como “Consta no DDA”` : ""}{r.codigos ? ` · ${r.codigos} receberam o código de barras` : ""}</summary>
              <ul className="dda-lista">{c.conciliados.map((p) => (
                <li key={p.b.id} className="dda-it"><div className="dda-it-l"><b>{p.b.fornecedor}</b><small>DDA: {p.t.beneficiario} · vence {ddmm(p.t.vencimento)} · {p.motivo}</small></div><div className="dda-it-r"><b>{brl(p.t.valor)}</b><span className="pill p-ok">Conciliado</span></div></li>
              ))}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
