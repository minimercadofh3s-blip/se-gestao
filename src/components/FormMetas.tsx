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
              <span className="meta-in"><i>{c.unidade}</i><CampoNumero nome={c.chave} unidade={c.unidade} inicial={c.valor} rotulo={c.nome} /></span>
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

/** Máscara enquanto digita: R$ → 1.234,56 (os dígitos entram pelos centavos, como no app do banco);
 *  % → até uma casa depois da vírgula (24,5); nº → inteiro com ponto de milhar (1.250). */
function mascara(unidade: string, txt: string): string {
  if (unidade === "R$") {
    const d = txt.replace(/\D/g, "").replace(/^0+/, "");
    if (!d) return "";
    const n = Number(d) / 100;
    return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (unidade === "%") {
    const [i, ...resto] = txt.replace(/[^\d,]/g, "").split(",");
    return resto.length ? `${i || "0"},${resto.join("").slice(0, 1)}` : i;
  }
  const d = txt.replace(/\D/g, "");
  return d ? Number(d).toLocaleString("pt-BR") : "";
}

function CampoNumero({ nome, unidade, inicial, rotulo }: { nome: string; unidade: string; inicial: string; rotulo: string }) {
  // Valor que já vem do sistema em reais: garante as duas casas (140.000 → 140.000,00).
  const [v, setV] = useState(() => (unidade === "R$" && inicial && !inicial.includes(",") ? inicial + ",00" : inicial));
  return <input name={nome} value={v} onChange={(e) => setV(mascara(unidade, e.target.value))} inputMode={unidade === "%" ? "decimal" : "numeric"} autoComplete="off" aria-label={rotulo} />;
}
