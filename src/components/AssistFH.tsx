"use client";
// Botão flutuante e janela de conversa da Assist FH.
// Nesta primeira versão só a tela existe: a ligação com a IA (API da Anthropic,
// pelo servidor, com a chave guardada em variável de ambiente) vem numa etapa futura.
import { useState, type FormEvent } from "react";
import { Criancas } from "./Criancas";

const SUGESTOES = ["Quanto vence hoje?", "Em que dia o saldo fica negativo?", "Quanto ainda posso comprar em dezembro?", "Como foram as vendas da semana?"];
const AVISO = "Ainda estou sendo preparada. Quando o sistema estiver ligado ao banco de dados, vou responder com os números da loja, sem inventar nada.";

type Msg = { de: "u" | "a"; texto: string };

export function AssistFH() {
  const [aberto, setAberto] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { de: "a", texto: "Olá! Sou a Assist FH, a assistente do SE Gestão. Pergunte sobre banco, boletos, compras, vendas, margem ou funcionários." },
  ]);
  const [texto, setTexto] = useState("");

  const perguntar = (q: string) => {
    q = q.trim();
    if (!q) return;
    setMsgs((m) => [...m, { de: "u", texto: q }, { de: "a", texto: AVISO }]);
    setTexto("");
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
      </div>
      {msgs.length === 1 && (
        <div className="sugs">
          {SUGESTOES.map((s) => <button key={s} type="button" onClick={() => perguntar(s)}>{s}</button>)}
        </div>
      )}
      <form className="chf" onSubmit={enviar}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pergunte algo sobre a loja" autoComplete="off" aria-label="Pergunta" />
        <button>Enviar</button>
      </form>
    </div>
  );
}
