"use client";
// Últimas contagens do balanço, com botão para apagar uma linha lançada errada.
import { useTransition } from "react";
import { apagarLinhaBalanco } from "@/app/(sistema)/estoque/balanco/acoes";

export type LinhaBal = { linha: number; data: string; setor: string; codigo: string; produto: string; qtd: string; un: string; quem: string };

export function BalancoLinhas({ linhas }: { linhas: LinhaBal[] }) {
  const [apagando, iniciar] = useTransition();
  if (!linhas.length) return <p className="sub2" style={{ padding: "0 18px 16px" }}>Nenhum produto contado ainda.</p>;
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Setor</th><th>Produto / código</th><th style={{ textAlign: "right" }}>Qtd</th><th>Quem</th><th></th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.linha}>
              <td>{l.setor}</td>
              <td><b>{l.produto || "—"}</b>{l.codigo && <div className="sub2">{l.codigo}</div>}</td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}><b>{l.qtd}</b> {l.un}</td>
              <td className="sub2">{l.quem}</td>
              <td style={{ textAlign: "right" }}>
                <button type="button" className="btn-sec bal-apagar" disabled={apagando}
                  onClick={() => confirm(`Apagar ${l.produto || l.codigo} (${l.qtd} ${l.un})?`) && iniciar(async () => { const r = await apagarLinhaBalanco(l.linha); if ("erro" in r) alert(r.erro); })}>Apagar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
