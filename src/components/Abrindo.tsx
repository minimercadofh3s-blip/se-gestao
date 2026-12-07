"use client";
// Mostra que a aba tocada está abrindo (enquanto o servidor monta a página): a aba pisca e ganha um círculo girando.
import { useLinkStatus } from "next/link";

export function Abrindo() {
  const { pending } = useLinkStatus();
  return pending ? <i className="abrindo" role="status" aria-label="Abrindo" /> : null;
}
