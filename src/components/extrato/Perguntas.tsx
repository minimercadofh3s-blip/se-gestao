"use client";
// Banco › Conciliação: o questionário. Cada nome que o site não reconheceu aparece uma vez, com os lançamentos dele;
// a resposta vale para todos os lançamentos desse nome, agora e nos próximos extratos.
import { useState, useTransition } from "react";
import { responderNome } from "@/app/(sistema)/banco/conciliacao/acoes";
import { ENTRADAS, SAIDAS } from "@/lib/extrato/classificar";

type Pergunta = { nome: string; total: number; qtd: number; exemplo: string; datas: string[]; ceasa?: boolean };
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Opções na ordem em que mais aparecem (o "Não identificado" e "Outra entrada" ficam de fora: são a falta de resposta). */
const OPC_SAIDA = SAIDAS.filter((g) => g !== "Não identificado");
const OPC_ENTRADA = ENTRADAS.filter((g) => g !== "Outra entrada" && !g.startsWith("Cartão") && g !== "Vale-alimentação");

export function Perguntas({ perguntas, podeResponder }: { perguntas: Pergunta[]; podeResponder: boolean }) {
  const [feitas, setFeitas] = useState<Record<string, string>>({});
  const [msgs, setMsgs] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const [emUso, setEmUso] = useState<string | null>(null);
  const responder = (p: Pergunta, grupo: string) => {
    setEmUso(p.nome); setErro("");
    iniciar(async () => {
      const r = await responderNome(p.exemplo, grupo);
      if (!r.ok) setErro(r.erro ?? "Não foi possível salvar.");
      else { setFeitas((f) => ({ ...f, [p.nome]: grupo })); if (r.msg) setMsgs((m) => ({ ...m, [p.nome]: r.msg! })); }
      setEmUso(null);
    });
  };
  if (!perguntas.length) return <p className="hf-mute">Nada para responder: todos os lançamentos estão classificados. ✓</p>;
  return (
    <div className="ex-perg">
      {erro && <p className="entrada-msg erro">{erro}</p>}
      {perguntas.map((p) => {
        const opcoes = p.total > 0 ? OPC_ENTRADA : OPC_SAIDA;
        const feita = feitas[p.nome];
        return (
          <div key={p.nome} className={"ex-q" + (feita ? " feita" : "")}>
            <div className="ex-q-cab">
              <b>{p.nome}</b>
              <span className={p.total > 0 ? "ex-ent" : "ex-sai"}>{p.total > 0 ? "+" : "−"}{brl(Math.abs(p.total))}</span>
              <small>{p.qtd} {p.qtd > 1 ? "lançamentos" : "lançamento"} · {p.datas.join(", ")}</small>
            </div>
            {feita ? <p className="ex-ok">✓ {feita}{msgs[p.nome] && <small> · {msgs[p.nome]}</small>}</p> : podeResponder ? (
              <div className="ex-resp">
              {p.ceasa && <button type="button" className="btn-sec ex-ceasa" disabled={salvando && emUso === p.nome} onClick={() => responder(p, "Compra do Ceasa")}>É do Ceasa? ✓ Sim</button>}
              <select className="ex-sel" value="" disabled={salvando && emUso === p.nome} onChange={(e) => e.target.value && responder(p, e.target.value)} aria-label={"O que é " + p.nome}>
                <option value="">{salvando && emUso === p.nome ? "Salvando…" : p.total > 0 ? "Esta entrada é…" : "Esta saída é…"}</option>
                {opcoes.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              </div>
            ) : <p className="hf-mute">O dono ou o gerente respondem.</p>}
          </div>
        );
      })}
    </div>
  );
}
