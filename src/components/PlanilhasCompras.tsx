"use client";
// Boletos › planilhas de compras ligadas ao site e formulário para ligar a do mês novo.
import { useActionState } from "react";
import { ligarPlanilhaCompras } from "@/app/(sistema)/acoes-planilhas";
import { AtualizarPlanilha } from "./AtualizarPlanilha";
import { quandoFoi } from "@/lib/datas";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nome = (m: string) => MESES[Number(m.slice(5, 7)) - 1] + "/" + m.slice(0, 4);

type Ligada = { tipo: string; planilha_id: string; ultima_leitura: string | null; ultimo_erro: string | null };

export function PlanilhasCompras({ ligadas, mesesParaLigar }: { ligadas: Ligada[]; mesesParaLigar: string[] }) {
  const [estado, ligar, ligando] = useActionState(ligarPlanilhaCompras, null);
  const ultima = ligadas.map((l) => l.ultima_leitura).filter(Boolean).sort().at(-1) ?? null;
  const erro = ligadas.find((l) => l.ultimo_erro)?.ultimo_erro ?? null;
  return (
    <div className="card c12">
      <div className="ch"><h2>Planilhas de compras</h2><span className="sub2">os boletos vêm da aba BASE DE NOTAS</span></div>
      <div className="cb">
        <AtualizarPlanilha titulo={"Ligadas: " + (ligadas.map((l) => nome(l.tipo.slice(8))).join(", ") || "nenhuma")} ultima={ultima} erro={erro} />
        <ul className="pl-lista">
          {ligadas.map((l) => (
            <li key={l.tipo}>
              <a href={"https://docs.google.com/spreadsheets/d/" + l.planilha_id} target="_blank" rel="noreferrer">Compras {nome(l.tipo.slice(8))}</a>
              <span>{l.ultimo_erro ? <em className="bad">{l.ultimo_erro}</em> : quandoFoi(l.ultima_leitura) ? "lida em " + quandoFoi(l.ultima_leitura) : "ainda não lida"}</span>
            </li>
          ))}
        </ul>
        <form action={ligar} className="pl-form">
          <b>Ligar a planilha de um mês</b>
          <span className="sub2">Mês novo ou mês antigo (ex.: outubro): a planilha precisa estar dentro da pasta SE Gestão no Drive. Escolha o mês e cole o link dela aqui.</span>
          <div className="pl-campos">
            <select name="mes" defaultValue={mesesParaLigar[0]}>
              {mesesParaLigar.map((m) => <option key={m} value={m}>{nome(m)}</option>)}
            </select>
            <input name="link" placeholder="https://docs.google.com/spreadsheets/d/…" autoComplete="off" />
            <button className="btn" disabled={ligando}>{ligando ? "Ligando…" : "Ligar planilha"}</button>
          </div>
          {estado && <span className={estado.ok ? "ok" : "bad"}>{estado.mensagem}</span>}
        </form>
      </div>
    </div>
  );
}
