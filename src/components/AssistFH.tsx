"use client";
// Botão flutuante e janela da Assist FH: perguntas prontas, respondidas pelo sistema com os dados reais da loja.
import { useEffect, useRef, useState } from "react";
import { Criancas } from "./Criancas";
import { PERGUNTAS, type IdPergunta } from "@/lib/respostas";

type Msg = { de: "u" | "a"; texto: string };

export function AssistFH({ apelido }: { apelido: string }) {
  const [aberto, setAberto] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { de: "a", texto: `Oi, ${apelido}, tudo bem? Sou a Assist FH. Toque numa pergunta abaixo e eu respondo com os números da loja.` },
  ]);
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [msgs, pensando]);

  async function perguntar(id: IdPergunta, texto: string) {
    if (pensando) return;
    setMsgs((m) => [...m, { de: "u", texto }]);
    setPensando(true);
    let resposta: string;
    try {
      const r = await fetch("/api/assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const dados = r.headers.get("content-type")?.includes("json") ? await r.json() : null;
      resposta = dados?.resposta ?? "Sua sessão expirou. Recarregue a página e entre de novo.";
    } catch {
      resposta = "Sem conexão. Confira a internet e tente de novo.";
    }
    setMsgs((m) => [...m, { de: "a", texto: resposta }]);
    setPensando(false);
  }

  if (!aberto)
    return (
      <button className="fab" onClick={() => setAberto(true)} aria-label="Abrir assistente">
        <span className="kidfab"><Criancas /></span>
        <span className="txt">Pergunte ao Assist FH</span>
      </button>
    );

  return (
    <div className="chat" role="dialog" aria-label="Assist FH">
      <div className="chh">
        <div className="kidbox"><Criancas /></div>
        <div><b>Assist FH</b><small>Responde com os dados do sistema</small></div>
        <button onClick={() => setAberto(false)} aria-label="Fechar">×</button>
      </div>
      <div className="msgs">
        <div className="hello"><Criancas /><b>Assist FH</b><span>Sua assistente do SE Gestão</span></div>
        {msgs.map((m, i) => <div key={i} className={"msg " + m.de}>{m.texto}</div>)}
        {pensando && <div className="msg a pensando">Consultando os dados da loja…</div>}
        <div ref={fim} />
      </div>
      <div className="sugs sugs-fixas">
        {PERGUNTAS.map((p) => (
          <button key={p.id} type="button" disabled={pensando} onClick={() => perguntar(p.id, p.texto)}>{p.texto}</button>
        ))}
      </div>
    </div>
  );
}
