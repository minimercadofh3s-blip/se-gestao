import "server-only";
import { cookies } from "next/headers";
import { OPCOES, PADRAO, type Preferencia } from "./preferencias";

export async function preferencias(): Promise<Record<Preferencia, string>> {
  const c = await cookies();
  const ler = (k: Preferencia) => { const v = c.get("pref_" + k)?.value; return v && OPCOES[k].some(([id]) => id === v) ? v : PADRAO[k]; };
  return { tema: ler("tema"), cor: ler("cor"), texto: ler("texto") };
}
