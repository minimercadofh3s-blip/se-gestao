"use client";
// Cabeçalho: o círculo com as iniciais abre o menu do usuário (Configurações, Manual, Sair).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function MenuUsuario({ iniciais, email, loja }: { iniciais: string; email: string; loja: string | null }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const caminho = usePathname();
  // Fecha ao trocar de página e ao tocar fora do menu.
  useEffect(() => { ref.current?.removeAttribute("open"); }, [caminho]);
  useEffect(() => {
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) ref.current.removeAttribute("open"); };
    document.addEventListener("click", fora);
    return () => document.removeEventListener("click", fora);
  }, []);
  return (
    <details className="um" ref={ref}>
      <summary className="av" aria-label="Abrir o menu do usuário" title={email}>{iniciais || "SE"}</summary>
      <div className="um-caixa">
        <div className="um-quem"><b>{loja ?? "SE Gestão"}</b><small>{email}</small></div>
        <Link href="/configuracoes">Configurações</Link>
        <Link href="/configuracoes/manual">Manual da plataforma</Link>
        <Link href="/configuracoes#senha">Mudar senha</Link>
        <form action="/auth/sair" method="post"><button>Sair</button></form>
      </div>
    </details>
  );
}
