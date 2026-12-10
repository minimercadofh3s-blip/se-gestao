"use client";
// "Baixar PDF": abre a impressão do navegador já com o layout de papel (sem menus e botões).
// No celular e no computador, é só escolher "Salvar como PDF".
import { Svg } from "./Icone";

export function BotaoPdf({ claro = false, texto = "Baixar PDF" }: { claro?: boolean; texto?: string }) {
  return (
    <button type="button" className={"btn-pdf no-print" + (claro ? " claro" : "")} onClick={() => window.print()} title="Abre a impressão: escolha “Salvar como PDF”">
      <Svg nome="download" /> {texto}
    </button>
  );
}
