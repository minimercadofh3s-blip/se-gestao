"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { APELIDOS } from "@/lib/apelidos";

/** Guarda como o site deve chamar quem usa este aparelho. */
export async function trocarApelido(apelido: string) {
  if (!(APELIDOS as readonly string[]).includes(apelido)) return;
  (await cookies()).set("apelido", apelido, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax", httpOnly: true, secure: true });
  revalidatePath("/", "layout");
}
