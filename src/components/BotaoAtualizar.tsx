"use client";
// Botão "Atualizar" do cabeçalho: busca os dados de novo sem precisar recarregar a página
// (no celular, com o site aberto como app, não existe o botão de recarregar do navegador).
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function BotaoAtualizar({ hora }: { hora: string }) {
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  return (
    <button type="button" className={"chipx atualizar" + (carregando ? " girando" : "")} onClick={() => iniciar(() => router.refresh())}
      aria-label="Atualizar os dados da tela" title="Atualizar os dados da tela" disabled={carregando}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
      <span>{carregando ? "Atualizando…" : `Atualizar · ${hora}`}</span>
    </button>
  );
}
