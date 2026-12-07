"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { OPCOES, type Preferencia } from "@/lib/preferencias";
import { COOKIE_QUADROS, lerOcultos } from "@/lib/quadrosPainel";

/** Guarda uma preferência neste aparelho (tema, cor, tamanho do texto). */
export async function salvarPreferencia(k: Preferencia, v: string) {
  if (!OPCOES[k]?.some(([id]) => id === v)) return;
  (await cookies()).set("pref_" + k, v, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax", httpOnly: true, secure: true });
  revalidatePath("/", "layout");
}

/** Guarda quais quadros do Painel ficam escondidos neste aparelho. */
export async function salvarQuadrosPainel(ocultos: string[]) {
  const lista = lerOcultos(ocultos.join(","));
  (await cookies()).set(COOKIE_QUADROS, lista.join(","), { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax", httpOnly: true, secure: true });
  revalidatePath("/");
}
