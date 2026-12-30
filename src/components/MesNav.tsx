// Setas para trocar de mês (‹ Novembro de 2026 ›). Não deixa passar de `atual` (o último mês que a tela aceita).
import Link from "next/link";
import { nomeDoMes, somarMes } from "@/lib/meses";

export function MesNav({ mes, atual, caminho }: { mes: string; atual: string; caminho: string }) {
  const prox = somarMes(mes, 1);
  return (
    <div className="mesnav">
      <Link href={`${caminho}?mes=${somarMes(mes, -1)}`} scroll={false} aria-label="Mês anterior">‹</Link>
      <b>{nomeDoMes(mes)}</b>
      {prox <= atual ? <Link href={`${caminho}?mes=${prox}`} scroll={false} aria-label="Próximo mês">›</Link> : <span className="dis" aria-hidden="true">›</span>}
    </div>
  );
}
