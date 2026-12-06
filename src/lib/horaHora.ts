// Venda de hoje hora a hora (aba "Vendas por Hora", atualizada de hora em hora pela rotina do computador da loja).
// Compara com o mesmo dia da semana passada NO MESMO HORÁRIO e estima o fechamento do dia
// pela "curva" dos últimos 4 mesmos dias da semana (que parte do dia costuma estar vendida até esta hora).
import { brl } from "./formato";
import { somarDias } from "./datas";
import type { Coluna } from "@/components/painel/Graficos";

export type VendaHora = { data: string; horas: number[]; total: number };
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const pct = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

export function montarHoraHora({ hoje, hora, inicio, dias }: { hoje: string; hora: number; inicio: number; dias: VendaHora[] }) {
  const de = new Map(dias.map((d) => [d.data, d]));
  const dHoje = de.get(hoje);
  const ant = de.get(somarDias(hoje, -7));
  const n = dias[0]?.horas.length ?? 14;
  const ate = Math.max(-1, Math.min(n - 1, hora - inicio)); // índice da hora atual (a hora em andamento conta)
  const acum = (d: VendaHora | undefined, i: number) => (d ? soma(d.horas.slice(0, i + 1)) : 0);
  // Compara só até a última hora que já chegou (a hora em andamento pode ainda não estar na planilha).
  const ultima = dHoje ? dHoje.horas.reduce((u, v, i) => (v > 0 ? i : u), -1) : -1;
  const corte = ultima >= 0 ? Math.min(ate, ultima) : ate;
  // A rotina da loja grava às hh:10, então a última hora que chegou tem só ~10 minutos de venda.
  // Nos outros dias usamos o mesmo pedaço dessa hora, para a comparação ser justa.
  const parcial = ultima >= 0 && ultima === corte && hora - inicio <= corte + 1 ? 10 / 60 : 1;
  const acumRef = (d: VendaHora | undefined) => (d ? acum(d, corte - 1) + (d.horas[corte] ?? 0) * parcial : 0);
  const vendido = acum(dHoje, corte), antMesmoHorario = acumRef(ant);

  // Parte do dia que costuma estar vendida até esta hora (últimos 4 mesmos dias da semana).
  const iguais = [7, 14, 21, 28].map((k) => de.get(somarDias(hoje, -k))).filter((d): d is VendaHora => !!d && d.total > 0);
  const partes = iguais.map((d) => acumRef(d) / d.total).filter((p) => p > 0);
  const parte = partes.length ? soma(partes) / partes.length : null;
  const previsao = parte && vendido && parte < 0.98 ? vendido / parte : null;

  // A venda parou de chegar? (loja aberta e as últimas horas sem nada, quando normalmente vende)
  const esperado = (i: number) => (iguais.length ? soma(iguais.map((d) => d.horas[i] ?? 0)) / iguais.length : 0);
  const horasSem = ultima < ate ? Array.from({ length: ate - ultima }, (_, k) => ultima + 1 + k) : [];
  const parou = ate >= 1 && horasSem.length >= 2 && soma(horasSem.map(esperado)) > 300;

  // Pico e hora mais fraca (média dos últimos 28 dias, só horas com venda)
  const ult28 = dias.filter((d) => d.data < hoje && d.data >= somarDias(hoje, -28) && d.total > 0);
  const media = Array.from({ length: n }, (_, i) => (ult28.length ? soma(ult28.map((d) => d.horas[i] ?? 0)) / ult28.length : 0));
  const abertas = media.map((v, i) => ({ v, i })).filter((x) => x.v > 50);
  const pico = abertas.length ? abertas.reduce((a, b) => (b.v > a.v ? b : a)).i + inicio : null;
  const fraca = abertas.length ? abertas.reduce((a, b) => (b.v < a.v ? b : a)).i + inicio : null;

  const nomeAnt = `${SEMANA[dow(hoje)]} passad${dow(hoje) === 0 || dow(hoje) === 6 ? "o" : "a"}`;
  const colunas: Coluna[] = Array.from({ length: n }, (_, i) => {
    const v = dHoje && i <= ate ? dHoje.horas[i] : null, a = ant?.horas[i] ?? null;
    return {
      rotulo: `${inicio + i}h`, sub: "", valor: v || null, ref: a || null, destaque: i === ate, futuro: i > ate,
      dica: [`${inicio + i}h`, i > ate ? "ainda não chegou" : v ? `hoje: ${brl(v)}` : "hoje: sem venda", ...(a ? [`${nomeAnt}: ${brl(a)}`] : [])],
    };
  });

  return {
    temHoje: !!dHoje && vendido > 0, vendido, hora: inicio + corte, nomeAnt, antMesmoHorario,
    variacao: vendido && antMesmoHorario ? vendido / antMesmoHorario - 1 : null,
    variacaoTxt: vendido && antMesmoHorario ? pct(vendido / antMesmoHorario - 1) : null,
    previsao, parou, ultimaHora: ultima >= 0 ? inicio + ultima : null,
    pico, fraca, colunas, ultimoDia: dias.at(-1)?.data ?? null,
  };
}
