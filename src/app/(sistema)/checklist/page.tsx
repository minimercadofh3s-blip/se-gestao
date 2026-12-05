// Checklist do dia: o que o gestor confere toda manhã para o site (e as planilhas) ficarem em dia.
import { redirect } from "next/navigation";
import { ChecklistTela } from "@/components/ChecklistTela";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { montarChecklist } from "@/lib/checklist";

export default async function Checklist() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  return <ChecklistTela c={await montarChecklist(sessao.loja, hojeISO())} />;
}
