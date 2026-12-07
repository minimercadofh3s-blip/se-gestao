"use client";
// Abas dos módulos (sempre à vista) e sub-abas segmentadas.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Svg, type NomeIcone } from "./Icone";
import { Abrindo } from "./Abrindo";

const MODULOS: [string, string, NomeIcone, string?][] = [
  ["/", "Painel", "grid"], ["/cria-fluxo", "Cria Fluxo", "swap"], ["/checklist", "Checklist", "check"], ["/banco", "Banco", "wallet"], ["/boletos", "Boletos", "card"], ["/compras", "Compras", "cart"],
  ["/vendas", "Vendas", "chart"], ["/margem", "Margem", "pct"], ["/estoque", "Estoque", "box"],
  ["/funcionarios", "Funcionários", "users", "Equipe"], ["/dre", "DRE e custos", "list", "DRE"], ["/pessoal", "Pessoal", "lock"],
];

export function NavModulos({ pendencias }: { pendencias: number }) {
  const caminho = usePathname();
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(href + "/"));
  return (
    <nav className="mods" aria-label="Módulos">
      <div className="min">
        {MODULOS.map(([href, nome, icone, curto]) => (
          <Link key={href} href={href} className={(ativo(href) ? "on " : "") + (href === "/pessoal" ? "pv" : "")} aria-current={ativo(href) ? "page" : undefined}>
            <Svg nome={icone} />
            <span className="lg">{nome}</span>
            <span className="sh">{curto || nome}</span>
            {href === "/" && pendencias > 0 && <em>{pendencias}</em>}
            <Abrindo />
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function SubAbas({ abas, semMargemTopo }: { abas: [string, string, NomeIcone][]; semMargemTopo?: boolean }) {
  const caminho = usePathname();
  return (
    <div className="subnav" style={semMargemTopo ? { marginTop: 0 } : undefined}>
      <div className="seg">
        {abas.map(([href, nome, icone]) => (
          <Link key={href} href={href} scroll={false} className={caminho === href ? "on" : ""} aria-current={caminho === href ? "page" : undefined}>
            <Svg nome={icone} />
            {nome}
            <Abrindo />
          </Link>
        ))}
      </div>
    </div>
  );
}
