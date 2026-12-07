"use client";
// Banco › Conciliação › relatório da semana: checklist. O que confere sozinho já vem marcado;
// o resto tem ✓ / ✗ e um comentário opcional. A resposta fica guardada (quem respondeu e quando).
import { useState, useTransition } from "react";
import { responderCheck } from "@/app/(sistema)/banco/conciliacao/acoes";
import type { ItemRelatorio, Resposta } from "@/lib/extrato/relatorioSemana";

const ICONE = { ok: "✓", info: "i", atencao: "!", problema: "!" } as const;

function Item({ it, semana, r, podeResponder }: { it: ItemRelatorio; semana: string; r?: Resposta; podeResponder: boolean }) {
  const [resp, setResp] = useState<Resposta | undefined>(r);
  const [coment, setComent] = useState(r?.comentario ?? "");
  const [abrirComent, setAbrirComent] = useState(false);
  const [msg, setMsg] = useState("");
  const [salvando, iniciar] = useTransition();
  const responder = (x: "ok" | "nao" | null, escolha?: { rotulo: string; descricao: string; grupo: string }) => iniciar(async () => {
    setMsg("");
    const texto = escolha ? [escolha.rotulo, coment].filter(Boolean).join(" · ") : coment;
    const acao = escolha ? { tipo: "responderNome" as const, descricao: escolha.descricao, grupo: escolha.grupo } : x === "ok" ? it.pergunta?.acaoSim : undefined;
    const res = await responderCheck(semana, it.chave, x, texto, acao)
      .catch(() => ({ ok: false, erro: "Não consegui salvar. Confira a internet.", msg: undefined }));
    if (!res.ok) { setMsg(res.erro ?? "Erro."); return; }
    setResp(x ? { resposta: x, comentario: texto || null, por: null, em: new Date().toISOString() } : undefined);
    setAbrirComent(false);
    if (res.msg) setMsg(res.msg);
  });
  const feito = !it.pergunta || !!resp;
  return (
    <li className={`rs-it rs-${it.nivel}${feito ? " feito" : ""}${resp?.resposta === "nao" ? " nao" : ""}`}>
      <span className="rs-ic" aria-hidden>{resp ? (resp.resposta === "ok" ? "✓" : "✗") : ICONE[it.nivel]}</span>
      <div className="rs-tx">
        <b>{it.titulo}</b>
        {it.detalhe && <small>{it.detalhe}</small>}
        {resp && it.pergunta && (
          <small className="rs-resp">
            {resp.resposta === "ok" ? "✓ " + (it.pergunta.escolhas ? resp.comentario ?? "" : it.pergunta.sim + (resp.comentario ? ` · “${resp.comentario}”` : "")) : "✗ " + it.pergunta.nao + (resp.comentario ? ` · “${resp.comentario}”` : "")}
            {podeResponder && <button type="button" className="rs-link" disabled={salvando} onClick={() => responder(null)}>desfazer</button>}
          </small>
        )}
        {msg && <small className="rs-msg">{msg}</small>}
        {it.pergunta && !resp && podeResponder && (
          <div className="rs-bt">
            {it.pergunta.escolhas
              ? it.pergunta.escolhas.map((e, k) => <button key={e.grupo} type="button" className={k === 0 ? "btn rs-sim" : "btn-sec rs-esc"} disabled={salvando} onClick={() => responder("ok", e)}>{k === 0 ? "✓ " : ""}{e.rotulo}</button>)
              : <button type="button" className="btn rs-sim" disabled={salvando} onClick={() => responder("ok")}>✓ {it.pergunta.sim}</button>}
            <button type="button" className="btn-sec rs-nao" disabled={salvando} onClick={() => responder("nao")}>✗ {it.pergunta.nao}</button>
            {!abrirComent && <button type="button" className="rs-link" onClick={() => setAbrirComent(true)}>+ comentário</button>}
            {abrirComent && <input className="rs-com" value={coment} maxLength={500} placeholder="Comentário (opcional)" onChange={(e) => setComent(e.target.value)} />}
          </div>
        )}
      </div>
    </li>
  );
}

export function RelatorioSemana({ itens, respostas, semana, rotulo, podeResponder, falta }: { itens: ItemRelatorio[]; respostas: Record<string, Resposta>; semana: string; rotulo: string; podeResponder: boolean; falta?: string }) {
  const perguntas = itens.filter((i) => i.pergunta);
  const respondidas = perguntas.filter((i) => respostas[i.chave]).length;
  const [verTudo, setVerTudo] = useState(false);
  const pendentes = itens.filter((i) => i.pergunta && !respostas[i.chave]);
  const resto = itens.filter((i) => !(i.pergunta && !respostas[i.chave]));
  return (
    <div className="card c12 rs">
      <div className="ch">
        <h2>Relatório da semana</h2>
        <span className="sub2">{rotulo} · {perguntas.length ? `${respondidas} de ${perguntas.length} conferidos` : "nada para conferir"}</span>
      </div>
      {perguntas.length > 0 && <div className="rs-prog" aria-hidden><span style={{ width: `${(respondidas / perguntas.length) * 100}%` }} /></div>}
      {falta && <p className="entrada-msg erro">{falta}</p>}
      <ul className="rs-lista">
        {pendentes.map((it) => <Item key={it.chave} it={it} semana={semana} r={respostas[it.chave]} podeResponder={podeResponder} />)}
        {(verTudo || !pendentes.length ? resto : resto.filter((i) => i.nivel !== "ok")).map((it) => <Item key={it.chave} it={it} semana={semana} r={respostas[it.chave]} podeResponder={podeResponder} />)}
      </ul>
      {pendentes.length > 0 && !verTudo && resto.some((i) => i.nivel === "ok") && (
        <button type="button" className="rs-link rs-mais" onClick={() => setVerTudo(true)}>ver também o que já confere ({resto.filter((i) => i.nivel === "ok").length})</button>
      )}
    </div>
  );
}
