"use client";
// Cria Fluxo › Parâmetros: formulário do saldo de abertura, da meta de geração e das reservas.
import { useActionState } from "react";
import { salvarParametros, type Resultado } from "@/app/(sistema)/cria-fluxo/acoes";

export type ValoresParametros = {
  abertura: string; saldoBanco: string; caixaFisico: string; pctMeta: string;
  prolaboreSemana: string; reservaMin: string; reservaSeg: string;
};

export function FormParametros({ v, hoje, podeEditar }: { v: ValoresParametros; hoje: string; podeEditar: boolean }) {
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(salvarParametros, null);
  return (
    <form action={acao} className="form-grade">
      <fieldset disabled={!podeEditar} style={{ display: "contents" }}>
        <label className="c4">Data de abertura
          <input name="abertura" type="date" defaultValue={v.abertura} max={hoje} />
        </label>
        <label className="c4">Conta Itaú: saldo na abertura
          <input name="saldo_banco" inputMode="decimal" autoComplete="off" placeholder="Ex.: 3.849,00" defaultValue={v.saldoBanco} />
        </label>
        <label className="c4">Dinheiro no caixa na abertura (gaveta + cofre)
          <input name="caixa_fisico" inputMode="decimal" autoComplete="off" placeholder="Ex.: 1.482,00" defaultValue={v.caixaFisico} />
        </label>
        <label className="c3">Meta de geração de caixa (% da venda)
          <input name="pct_meta" inputMode="decimal" autoComplete="off" required defaultValue={v.pctMeta} />
        </label>
        <label className="c3">Pró-labore orçado por semana
          <input name="prolabore_semana" inputMode="decimal" autoComplete="off" required defaultValue={v.prolaboreSemana} />
        </label>
        <label className="c3">Reserva mínima de caixa
          <input name="reserva_min" inputMode="decimal" autoComplete="off" required defaultValue={v.reservaMin} />
        </label>
        <label className="c3">Reserva de segurança (alvo)
          <input name="reserva_seg" inputMode="decimal" autoComplete="off" required defaultValue={v.reservaSeg} />
        </label>
        <div className="c12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          {podeEditar && <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar parâmetros"}</button>}
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          {estado?.ok && <span className="entrada-msg ok">Parâmetros salvos. A meta semanal já usa os novos valores.</span>}
        </div>
      </fieldset>
    </form>
  );
}
