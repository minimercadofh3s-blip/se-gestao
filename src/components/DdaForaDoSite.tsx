"use client";
// Boletos › Boletos no banco e fora do site: o que o PDF do DDA mostrou e não está lançado.
// Cada boleto tem situação e comentário de quem analisou, e pode ser lançado no site.
import { useState, useTransition } from "react";
import { comentarDda, lancarDoDda } from "@/app/(sistema)/boletos/acoes";
import { CATEGORIAS, MERCADORIA } from "@/lib/categorias";
import { categoriaDoDda, RESOLVIDAS, SITUACOES_DDA, type TituloGuardado } from "@/lib/dda";
import { brl } from "@/lib/formato";


const br = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const COR: Record<string, string> = { pendente: "p-bad", analise: "p-warn", cancelado: "p-mute", fraude: "p-bad", nao_reconhecido: "p-mute", pago_fora: "p-ok" };
const nomeSit = (s: string) => SITUACOES_DDA.find(([k]) => k === s)?.[1] ?? s;

function Item({ t }: { t: TituloGuardado }) {
  const sug = t.sugestao ?? categoriaDoDda(t);
  const [sit, setSit] = useState(t.situacao);
  const [obs, setObs] = useState(t.comentario);
  const [cat, setCat] = useState(sug);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [lancado, setLancado] = useState(false);
  const [salvando, iniciar] = useTransition();
  const base = cat.categoria === MERCADORIA ? [] : CATEGORIAS.find(([c]) => c === cat.categoria)?.[1] ?? [];
  const contas = cat.conta && !base.includes(cat.conta) ? [cat.conta, ...base] : base;
  // Cancelado, fraude, não reconhecido ou pago por outro meio: não é conta a pagar, então não se lança (nem vira custo)
  const naoLancar = RESOLVIDAS.includes(sit);
  const mudou = sit !== t.situacao || obs.trim() !== t.comentario;
  const salvar = () => iniciar(async () => {
    const r = await comentarDda(t.chave, sit, obs);
    setMsg(r.ok ? { ok: true, t: "Salvo." } : { ok: false, t: r.erro ?? "Não foi possível salvar." });
  });
  const lancar = () => iniciar(async () => {
    const r = await lancarDoDda(t, cat.categoria, cat.conta);
    if (!r.ok) setMsg({ ok: false, t: r.erro ?? "Não foi possível lançar." });
    else { setLancado(true); setMsg({ ok: true, t: r.aviso ? "Lançado no site, mas a " + r.aviso : "Lançado no site e conciliado com o DDA." }); }
  });
  if (lancado) return <li className="dda-it"><div className="dda-it-l"><b>{t.beneficiario}</b><small className="dda-ok">{msg?.t}</small></div><div className="dda-it-r"><b>{brl(t.valor)}</b><span className="pill p-ok">Lançado</span></div></li>;
  return (
    <li className={"dda-it dda-fs" + (t.proposta ? " proposta" : "")}>
      <div className="dda-fs-top">
        <div className="dda-it-l">
          <b>{t.beneficiario}</b>
          <small>CNPJ {t.cnpj} · vence {br(t.vencimento)}{t.documento ? " · doc. " + t.documento : ""}{t.tipo ? " · " + t.tipo : ""}</small>
          <small>No DDA desde {br(t.primeiroEm)}{t.vistoEm !== t.primeiroEm ? ` · último PDF em ${br(t.vistoEm)}` : ""}</small>
          {t.situacao === "fraude" && <small className="dda-erro"><b>Suspeita de fraude: não pague.</b> Se o boleto voltar a aparecer, conteste no Itaú e guarde o comentário com o que foi verificado.</small>}
          {t.proposta && <small className="dda-alerta">Boleto de proposta: não é cobrança de dívida. Só deve ser pago se a loja contratou o serviço.</small>}
        </div>
        <div className="dda-it-r"><b>{brl(t.valor)}</b><span className={"pill " + (COR[t.situacao] ?? "p-mute")}>{nomeSit(t.situacao)}</span></div>
      </div>
      <div className="dda-fs-form">
        <div className="dda-fs-linha">
          <label><span>Situação</span>
            <select value={sit} onChange={(e) => setSit(e.target.value)}>{SITUACOES_DDA.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
          {!naoLancar && <label><span>Categoria</span>
            <select value={cat.categoria} onChange={(e) => setCat({ categoria: e.target.value, conta: "" })}>{CATEGORIAS.map(([c]) => <option key={c} value={c}>{c}</option>)}</select>
          </label>}
          {!naoLancar && contas.length > 0 && (
            <label><span>Conta</span>
              <select value={cat.conta} onChange={(e) => setCat({ ...cat, conta: e.target.value })}>
                <option value="">Escolha (opcional)</option>
                {contas.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
        </div>
        <label className="dda-fs-obs"><span>Comentário</span>
          <textarea rows={2} maxLength={1000} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: liguei para o fornecedor, a nota chega amanhã" />
        </label>
        <div className="dda-fs-btns">
          <button type="button" className={naoLancar ? "btn" : "btn-sec"} disabled={salvando || !mudou} onClick={salvar}>Salvar análise</button>
          <span className="dda-fs-sep" />
          {!naoLancar && <button type="button" className={t.proposta ? "btn-sec" : "btn"} disabled={salvando} onClick={lancar}>Lançar no site como {cat.categoria}{cat.conta ? " › " + cat.conta : ""}</button>}
        </div>
        {naoLancar && <small className="dda-fs-quando">Com esta situação o boleto não é lançado e não entra como custo da loja. Salve a análise: ele vai para Resolvidos, com o comentário guardado.</small>}
        {t.comentadoEm && !msg && <small className="dda-fs-quando">Última análise em {br(t.comentadoEm.slice(0, 10))}</small>}
        {msg && <small className={msg.ok ? "dda-ok" : "dda-erro"}>{msg.t}</small>}
      </div>
    </li>
  );
}

export function DdaForaDoSite({ itens }: { itens: TituloGuardado[] }) {
  const abertos = itens.filter((t) => !RESOLVIDAS.includes(t.situacao));
  const resolvidos = itens.filter((t) => RESOLVIDAS.includes(t.situacao));
  const pend = abertos.filter((t) => t.situacao === "pendente");
  if (!itens.length) return null;
  return (
    <div className="card c12 dda-imp" id="dda-fora">
      <div className="ch"><h2>Boletos no banco e fora do site</h2></div>
      <div className="dda-res" style={{ borderTop: 0, paddingTop: 0 }}>
        <p className="dda-sub" style={{ margin: 0 }}>
          Boletos que o DDA do Itaú mostrou e não estão lançados em Boletos. Analise cada um: se a loja deve, lance no site; se não, registre a situação e o motivo no comentário.
        </p>
        <div className="dda-kpis">
          <div className="bad"><b>{abertos.length}</b><span>Em aberto</span><small>{brl(abertos.reduce((s, t) => s + t.valor, 0))}</small></div>
          <div className="warn"><b>{pend.length}</b><span>Pendentes de análise</span><small>{brl(pend.reduce((s, t) => s + t.valor, 0))}</small></div>
          <div className="mute"><b>{resolvidos.length}</b><span>Resolvidos</span><small>cancelados, fraude, não reconhecidos ou pagos por outro meio</small></div>
          <div className="mute"><b>{itens.filter((t) => t.proposta).length}</b><span>Boletos de proposta</span><small>só pagar se contratado</small></div>
        </div>
        {abertos.length > 0 && <ul className="dda-lista">{abertos.map((t) => <Item key={t.chave} t={t} />)}</ul>}
        {resolvidos.length > 0 && (
          <details>
            <summary>Resolvidos ({resolvidos.length})</summary>
            <ul className="dda-lista">{resolvidos.map((t) => <Item key={t.chave} t={t} />)}</ul>
          </details>
        )}
      </div>
    </div>
  );
}
