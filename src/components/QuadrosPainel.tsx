"use client";
// Configurações › Quadros do Painel: marcar o que aparece. Salva na hora, neste aparelho.
import { useState, useTransition } from "react";
import { salvarQuadrosPainel } from "@/app/(sistema)/configuracoes/acoes";
import { QUADROS_PAINEL } from "@/lib/quadrosPainel";

export function QuadrosPainel({ ocultos }: { ocultos: string[] }) {
  const [oc, setOc] = useState(ocultos);
  const [salvando, iniciar] = useTransition();
  const [ok, setOk] = useState(false);
  const trocar = (id: string) => {
    const novo = oc.includes(id) ? oc.filter((x) => x !== id) : [...oc, id];
    setOc(novo); setOk(false);
    iniciar(async () => { await salvarQuadrosPainel(novo); setOk(true); });
  };
  return (
    <>
      <div className="qd-lista">
        {QUADROS_PAINEL.map(([id, nome]) => (
          <label key={id}><input type="checkbox" checked={!oc.includes(id)} onChange={() => trocar(id)} />{nome}</label>
        ))}
      </div>
      <p className="sub2" style={{ padding: "0 20px 16px", margin: 0 }}>{salvando ? "Salvando…" : ok ? "Salvo. O Painel já mostra assim." : "Desmarque o que você não quer ver no Painel. O resto do site não muda."}</p>
    </>
  );
}
