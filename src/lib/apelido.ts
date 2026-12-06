import "server-only";
// Como o site chama quem está usando ("Oi, Mercado Esperança, tudo bem?"). Cada pessoa escolhe no Painel; fica guardado no aparelho.
import { cookies } from "next/headers";
import { APELIDOS, APELIDO_PADRAO } from "./apelidos";

export async function apelidoAtual(): Promise<string> {
  const v = (await cookies()).get("apelido")?.value;
  return v && (APELIDOS as readonly string[]).includes(v) ? v : APELIDO_PADRAO;
}
export const oi = (apelido: string) => `Oi, ${apelido}, tudo bem?`;
