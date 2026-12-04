// O Fluxo de caixa mudou para Vendas › Fluxo do mês (igual à planilha). Este endereço só redireciona.
import { redirect } from "next/navigation";

export default async function Fluxo({ searchParams }: PageProps<"/banco/fluxo">) {
  const { mes } = await searchParams;
  redirect(typeof mes === "string" ? `/vendas?mes=${mes}` : "/vendas");
}
