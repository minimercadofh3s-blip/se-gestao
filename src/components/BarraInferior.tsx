"use client";
// Barra fixa embaixo da tela, só no celular: os 4 lugares mais usados a um toque do polegar.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Svg, type NomeIcone } from "./Icone";
import { Abrindo } from "./Abrindo";

const ATALHOS: [string, string, NomeIcone][] = [["/", "Painel", "grid"], ["/boletos", "Boletos", "card"], ["/cria-fluxo", "Cria Fluxo", "swap"], ["/banco", "Banco", "wallet"]];

export function BarraInferior({ pendencias }: { pendencias: number }) {
  const caminho = usePathname();
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(href + "/"));
  return (
    <nav className="barra-inf no-print" aria-label="Atalhos">
      {ATALHOS.map(([href, nome, icone]) => (
        <Link key={href} href={href} className={ativo(href) ? "on" : ""} aria-current={ativo(href) ? "page" : undefined}>
          <Svg nome={icone} />
          <span>{nome}</span>
          {href === "/" && pendencias > 0 && <em>{pendencias}</em>}
          <Abrindo />
        </Link>
      ))}
    </nav>
  );
}
