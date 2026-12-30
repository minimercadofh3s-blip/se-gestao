// Compras › PDF: escolhe o período (dia, semana, mês ou de tal a tal) e mostra as compras separadas por semana e por dia.
// O botão "Baixar PDF" abre a impressão do navegador: é só escolher "Salvar como PDF".
import { redirect } from "next/navigation";
import { hojeISO } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { mais } from "@/lib/planilhas/lerSemana";
import { PdfComprasTela } from "@/components/PdfComprasTela";
import { logoDaLoja } from "@/lib/logos";
import { carregarSemanasDeCompras } from "@/lib/comprasDaSemana";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const segundaDe = (d: string) => mais(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const fimDoMes = (m: string) => { const [a, mm] = m.split("-").map(Number); return new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10); };
const mesAntes = (d: string) => { const [a, m] = d.split("-").map(Number); return new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7); };

export default async function PdfCompras({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  const hoje = hojeISO();
  const seg = segundaDe(hoje);
  let de = typeof sp.de === "string" && ISO.test(sp.de) ? sp.de : seg;
  let ate = typeof sp.ate === "string" && ISO.test(sp.ate) ? sp.ate : mais(seg, 6);
  if (ate < de) [de, ate] = [ate, de];

  const mp = mesAntes(hoje);
  const atalhos: [string, string, string][] = [
    ["Hoje", hoje, hoje],
    ["Esta semana", seg, mais(seg, 6)],
    ["Semana passada", mais(seg, -7), mais(seg, -1)],
    ["Este mês", hoje.slice(0, 7) + "-01", fimDoMes(hoje.slice(0, 7))],
    ["Mês passado", mp + "-01", fimDoMes(mp)],
  ];

  const { semanas, erro } = await carregarSemanasDeCompras(sessao.loja.id);
  // Cada semana com só os dias dentro do período (e só os dias que tiveram compra)
  const blocos = semanas
    .map((s) => ({ segunda: s.segunda, dias: s.dias.filter((d) => d.data >= de && d.data <= ate && d.compras.length) }))
    .filter((s) => s.dias.length)
    .sort((a, b) => a.segunda.localeCompare(b.segunda));
  return <PdfComprasTela de={de} ate={ate} atalhos={atalhos} blocos={blocos} erro={erro} loja={sessao.loja.nome} logo={logoDaLoja(sessao.loja.cnpj)} />;
}
