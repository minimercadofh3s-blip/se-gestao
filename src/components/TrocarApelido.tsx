"use client";
// Painel: escolher como o site chama você ("Oi, Mercado Esperança" ou "Oi, Gestor Esperança").
import { useTransition } from "react";
import { trocarApelido } from "@/app/(sistema)/acoes-apelido";
import { APELIDOS } from "@/lib/apelidos";

export function TrocarApelido({ atual }: { atual: string }) {
  const [salvando, iniciar] = useTransition();
  return (
    <select className="apelido-sel" value={atual} disabled={salvando} aria-label="Como o site chama você"
      onChange={(e) => { const v = e.target.value; iniciar(() => trocarApelido(v)); }}>
      {APELIDOS.map((a) => <option key={a} value={a}>{a}</option>)}
    </select>
  );
}
