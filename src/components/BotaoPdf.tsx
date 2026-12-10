"use client";
// "Baixar PDF": abre a impressão do navegador já com o layout de papel (sem menus e botões).
// No celular e no computador, é só escolher "Salvar como PDF".
// Com `soCartao`, imprime só o quadro onde está o botão (o resto da página some do papel).
import type { MouseEvent } from "react";
import { Svg } from "./Icone";

function imprimirSo(e: MouseEvent<HTMLButtonElement>) {
  const alvo = e.currentTarget.closest(".card");
  if (!alvo) return window.print();
  const escondidos: Element[] = [];
  // Esconde, em cada nível até o <body>, tudo o que não é o quadro nem o caminho até ele
  for (let el: Element | null = alvo; el && el !== document.body; el = el.parentElement) {
    for (const irmao of Array.from(el.parentElement?.children ?? [])) {
      if (irmao !== el && !irmao.classList.contains("print-oculto")) { irmao.classList.add("print-oculto"); escondidos.push(irmao); }
    }
  }
  const limpar = () => { escondidos.forEach((x) => x.classList.remove("print-oculto")); window.removeEventListener("afterprint", limpar); };
  window.addEventListener("afterprint", limpar);
  window.print();
  // Alguns celulares não avisam o fim da impressão: limpa de qualquer jeito depois
  setTimeout(limpar, 60_000);
}

export function BotaoPdf({ claro = false, texto = "Baixar PDF", soCartao = false }: { claro?: boolean; texto?: string; soCartao?: boolean }) {
  return (
    <button type="button" className={"btn-pdf no-print" + (claro ? " claro" : "")} onClick={(e) => (soCartao ? imprimirSo(e) : window.print())} title="Abre a impressão: escolha “Salvar como PDF”">
      <Svg nome="download" /> {texto}
    </button>
  );
}
