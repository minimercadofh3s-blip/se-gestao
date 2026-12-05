"use client";
// Formulário das metas do mês: para cada indicador mostra o mês passado e uma sugestão (já preenchida).
import { useActionState, useState } from "react";
import { salvarMetas, type Resultado } from "@/app/(sistema)/vendas/metas/acoes";

export type CampoMeta = { chave: string; nome: string; explica: string; unidade: string; passado: string; sugestao: string; valor: string };

export function FormMetas({ mes, nomeMes, nomeAnt, foco, focos, campos, podeEditar }: {
  mes: string; nomeMes: string; nomeAnt: string; foco: string;
  focos: readonly { id: string; titulo: string; texto: string }[];
  campos: CampoMeta[]; podeEditar: boolean;
}) {
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(salvarMetas, null);
  const [escolhido, setEscolhido] = useState(foco);
  return (
    <form action={acao} className="metas-form">
      <input type="hidden" name="mes" value={mes} />
      <fieldset className="card metas-foco" disabled={!podeEditar}>
        <legend>1. Qual é o foco de {nomeMes}?</legend>
        <div className="focos">
          {focos.map((f) => (
            <label key={f.id} className={"foco-op" + (escolhido === f.id ? " on" : "")}>
              <input type="radio" name="foco" value={f.id} checked={escolhido === f.id} onChange={() => setEscolhido(f.id)} />
              <b>{f.titulo}</b><span>{f.texto}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="card" disabled={!podeEditar}>
        <legend>2. As metas do mês</legend>
        <p className="sub2 metas-ajuda">Já deixei uma sugestão em cada uma: um pouco melhor que {nomeAnt}. Ajuste se quiser. Deixe em branco a meta que não quer acompanhar.</p>
        <div className="metas-campos">
          {campos.map((c) => (
            <label key={c.chave} className="meta-campo">
              <span className="meta-nome">{c.nome}</span>
              <span className="meta-explica">{c.explica}</span>
              <span className="meta-in"><i>{c.unidade}</i><input name={c.chave} defaultValue={c.valor} inputMode="decimal" autoComplete="off" aria-label={c.nome} /></span>
              <span className="meta-ref">{nomeAnt}: <b>{c.passado}</b>{c.sugestao ? <> · sugestão: <b>{c.sugestao}</b></> : null}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {podeEditar ? (
        <div className="metas-salvar">
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          {estado?.ok && <span className="entrada-msg ok">Metas salvas! Elas já aparecem no Painel.</span>}
          <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar metas"}</button>
        </div>
      ) : <p className="sub2" style={{ padding: "0 4px" }}>Só o dono ou o gerente podem mudar as metas.</p>}
    </form>
  );
}
