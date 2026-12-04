"use client";
// Botão flutuante e janela de conversa da Assist FH.
// As perguntas vão para /api/assist, que junta os dados da loja e consulta a IA da Anthropic
// pelo servidor (a chave nunca chega ao navegador).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Criancas } from "./Criancas";

const SUGESTOES = ["Quantos boletos vencem hoje?", "Quanto tenho para pagar esta semana?", "Tem algum boleto atrasado?", "Qual o maior boleto do mês?"];

type Msg = { de: "u" | "a"; texto: string };

export function AssistFH() {
  const [aberto, setAberto] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { de: "a", texto: "Olá! Sou a Assist FH, a assistente do SE Gestão. Por enquanto eu enxergo os boletos e o saldo do banco. Pergunte o que quiser sobre eles." },
  ]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [msgs, pensando]);

  const perguntar = async (q: string) => {
    q = q.trim();
    if (!q || pensando) return;
    // A primeira mensagem (boas-vindas) não vai para a IA.
    const conversa: Msg[] = [...msgs.slice(1), { de: "u", texto: q }];
    setMsgs((m) => [...m, { de: "u", texto: q }]);
    setTexto("");
    setPensando(true);
    let resposta: string;
    try {
      const r = await fetch("/api/assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagens: conversa }) });
      const dados = r.headers.get("content-type")?.includes("json") ? await r.json() : null;
      resposta = dados?.resposta ?? dados?.erro ?? (r.status === 401 || r.redirected ? "Sua sessão expirou. Recarregue a página e entre de novo." : "Não consegui responder agora. Tente de novo.");
    } catch {
      resposta = "Sem conexão. Confira a internet e tente de novo.";
    }
    setMsgs((m) => [...m, { de: "a", texto: resposta }]);
    setPensando(false);
  };
  const enviar = (e: FormEvent) => { e.preventDefault(); perguntar(texto); };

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
      {msgs.length === 1 && (
        <div className="sugs">
          {SUGESTOES.map((s) => <button key={s} type="button" onClick={() => perguntar(s)}>{s}</button>)}
        </div>
      )}
      <form className="chf" onSubmit={enviar}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pergunte algo sobre a loja" autoComplete="off" aria-label="Pergunta" />
        <button disabled={pensando}>Enviar</button>
      </form>
    </div>
  );
}
