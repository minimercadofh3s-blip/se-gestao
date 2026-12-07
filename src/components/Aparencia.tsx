"use client";
// Configurações › Aparência: botões que trocam na hora o tema, a cor de destaque e o tamanho do texto.
import { useState, useTransition } from "react";
import { salvarPreferencia } from "@/app/(sistema)/configuracoes/acoes";
import { COR_AMOSTRA, OPCOES, type Preferencia } from "@/lib/preferencias";

const ROTULO: Record<Preferencia, string> = { tema: "Tema", cor: "Cor de destaque", texto: "Tamanho do texto" };

export function Aparencia({ atual }: { atual: Record<Preferencia, string> }) {
  const [salvando, iniciar] = useTransition();
  const [escolha, setEscolha] = useState(atual);
  const trocar = (k: Preferencia, v: string) => {
    setEscolha((e) => ({ ...e, [k]: v }));
    // Aplica na hora (sem esperar o servidor) e guarda neste aparelho.
    document.documentElement.setAttribute("data-" + k, v);
    iniciar(() => salvarPreferencia(k, v));
  };
  return (
    <div aria-busy={salvando}>
      {(Object.keys(OPCOES) as Preferencia[]).map((k) => (
        <div key={k} className="cfg-g">
          <div className="cfg-l">{ROTULO[k]}</div>
          <div className="cfg-ops" role="radiogroup" aria-label={ROTULO[k]}>
            {OPCOES[k].map(([id, nome]) => (
              <button key={id} type="button" role="radio" aria-checked={escolha[k] === id} className={"cfg-op" + (escolha[k] === id ? " on" : "")} onClick={() => trocar(k, id)}>
                {k === "cor" && <i style={{ background: COR_AMOSTRA[id] }} />}{nome}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
