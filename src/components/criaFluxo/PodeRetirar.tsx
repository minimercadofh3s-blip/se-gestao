"use client";
// "Pode retirar?": simula uma retirada (pró-labore, pagamento extra) num dia da semana antes de fazer.
import { useState } from "react";
import { simularRetirada, type DiaFluxo, type Veredito } from "@/lib/criaFluxo";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import { lerValor } from "@/lib/valor";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function PodeRetirar(p: { semana: DiaFluxo[]; meta: number; reservaMin: number; metaMes: number; proxima: { rotulo: string; meta: number } | null; desde: string }) {
  const opcoes = p.semana.filter((d) => d.data >= p.desde);
  const [valor, setValor] = useState("1.000,00");
  const [data, setData] = useState(opcoes[0]?.data ?? "");
  const [res, setRes] = useState<Veredito | null>(null);
  if (!opcoes.length) return <p className="cf-nota">A semana já terminou. Escolha a semana atual ou a próxima para simular.</p>;
  return (
    <div className="cf-sim">
      <form className="form-grade" style={{ padding: 0, gridTemplateColumns: "minmax(0,1fr)" }} onSubmit={(e) => {
        e.preventDefault();
        const v = lerValor(valor);
        if (!(v > 0)) { setRes({ tipo: "atencao", titulo: "Informe um valor maior que zero.", itens: [] }); return; }
        setRes(simularRetirada({ valor: v, data, semana: p.semana, meta: p.meta, reservaMin: p.reservaMin, metaMes: p.metaMes, proxima: p.proxima, brl }));
      }}>
        <label>Valor (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} autoComplete="off" /></label>
        <label>Quando
          <select value={data} onChange={(e) => setData(e.target.value)}>
            {opcoes.map((d) => <option key={d.data} value={d.data}>{DIAS[new Date(d.data + "T12:00:00Z").getUTCDay()]}, {ddmm(d.data)}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">Simular</button>
      </form>
      <div aria-live="polite">
        {res ? (
          <div className={"cf-veredito " + res.tipo}>
            <h3>{res.titulo}</h3>
            {res.itens.length > 0 && <ul>{res.itens.map((t) => <li key={t}>{t}</li>)}</ul>}
          </div>
        ) : (
          <div className="cf-veredito"><h3>Simule antes de retirar</h3><p className="cf-nota" style={{ margin: 0 }}>O sistema confere o saldo de cada dia até domingo, a reserva mínima e a meta da semana.</p></div>
        )}
      </div>
    </div>
  );
}
