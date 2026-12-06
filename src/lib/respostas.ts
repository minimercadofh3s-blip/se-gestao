// Assist FH: respostas prontas, calculadas pelo próprio sistema com os dados da loja (sem IA, sem custo).
import type { Boleto, Saldo } from "./dados";
import { ddmm, ddmmaaaa, nomeMes, proximoDiaUtil, somarDias } from "./datas";
import { brl } from "./formato";

export const PERGUNTAS = [
  { id: "comprar", texto: "O que posso comprar hoje?" },
  { id: "guardar", texto: "Quanto consigo guardar esta semana?" },
  { id: "dcc", texto: "Como fechou o caixa do mês (DCC)?" },
  { id: "escapou", texto: "Onde o dinheiro escapou?" },
  { id: "hoje", texto: "Quanto vence hoje?" },
  { id: "amanha", texto: "Quanto vence no próximo dia útil?" },
  { id: "semana", texto: "Quanto pago nos próximos 7 dias?" },
  { id: "atrasados", texto: "Tem boleto atrasado?" },
  { id: "mes", texto: "Quanto falta pagar no mês?" },
  { id: "maiores", texto: "Quais os maiores boletos do mês?" },
  { id: "saldo", texto: "Qual o saldo do banco?" },
] as const;

export type IdPergunta = (typeof PERGUNTAS)[number]["id"];

const total = (l: Boleto[]) => l.reduce((s, b) => s + b.valor, 0);
const qtd = (n: number) => (n === 1 ? "1 boleto" : n + " boletos");
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const diaSemana = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];

/** Lista "- Fornecedor: R$ 1.234,56" (no máximo 8 linhas, o resto resumido). */
function lista(l: Boleto[], comData = false): string {
  const linhas = l.slice(0, 8).map((b) => `- ${comData ? ddmm(b.pagarEm) + " · " : ""}${b.fornecedor}: ${brl(b.valor)}`);
  if (l.length > 8) linhas.push(`- e mais ${qtd(l.length - 8)}: ${brl(total(l.slice(8)))}`);
  return linhas.join("\n");
}

function doDia(abertos: Boleto[], dia: string, nome: string): string {
  const l = abertos.filter((b) => b.pagarEm === dia);
  if (!l.length) return `${nome} (${ddmm(dia)}) não tem nenhum boleto para pagar.`;
  return `${nome} (${ddmm(dia)}) são ${qtd(l.length)} para pagar, total de ${brl(total(l))}:\n${lista(l)}`;
}

/** Calcula a resposta de uma pergunta pronta. `boletos` deve cobrir dos últimos 90 dias até o fim do mês que vem. */
export function responder(id: IdPergunta, boletos: Boleto[], saldo: Saldo | null, hoje: string): string {
  const abertos = boletos.filter((b) => !b.pago);
  const inicioMes = hoje.slice(0, 8) + "01";
  const fimMes = somarDias(somarDias(inicioMes, 32).slice(0, 8) + "01", -1);
  const doMes = (l: Boleto[]) => l.filter((b) => b.pagarEm >= inicioMes && b.pagarEm <= fimMes);

  switch (id) {
    case "hoje":
      return doDia(abertos, hoje, "Hoje");

    case "amanha": {
      const dia = proximoDiaUtil(somarDias(hoje, 1));
      return doDia(abertos, dia, diaSemana(dia)[0].toUpperCase() + diaSemana(dia).slice(1));
    }

    case "semana": {
      const ate = somarDias(hoje, 7);
      const l = abertos.filter((b) => b.pagarEm >= hoje && b.pagarEm <= ate);
      if (!l.length) return `De hoje até ${ddmm(ate)} não tem nenhum boleto para pagar.`;
      return `De hoje até ${ddmm(ate)} são ${qtd(l.length)}, total de ${brl(total(l))}:\n${lista(l, true)}`;
    }

    case "atrasados": {
      const l = abertos.filter((b) => b.pagarEm < hoje);
      if (!l.length) return "Nenhum boleto atrasado. Tudo em dia!";
      return `Sim: ${qtd(l.length)} atrasado${l.length === 1 ? "" : "s"}, total de ${brl(total(l))}:\n${lista(l, true)}\n\nSe já ${l.length === 1 ? "foi pago, marque" : "foram pagos, marque"} como pago na tela Boletos.`;
    }

    case "mes": {
      const falta = doMes(abertos);
      const pago = doMes(boletos.filter((b) => b.pago));
      return `Em ${nomeMes(hoje)}: falta pagar ${brl(total(falta))} (${qtd(falta.length)}).\nJá foi pago ${brl(total(pago))} (${qtd(pago.length)}).\nTotal do mês: ${brl(total(falta) + total(pago))}.`;
    }

    case "maiores": {
      const l = [...doMes(boletos)].sort((a, b) => b.valor - a.valor).slice(0, 5);
      if (!l.length) return `Não há boletos lançados em ${nomeMes(hoje)}.`;
      return `Os maiores boletos de ${nomeMes(hoje)}:\n` + l.map((b) => `- ${ddmm(b.pagarEm)} · ${b.fornecedor}: ${brl(b.valor)}${b.pago ? " (pago)" : ""}`).join("\n");
    }

    case "saldo": {
      if (!saldo) return "O saldo do banco ainda não foi informado. No Painel, toque em Atualizar no cartão Saldo Itaú.";
      const deHoje = total(abertos.filter((b) => b.pagarEm === hoje));
      let t = `Saldo do Itaú informado para ${ddmmaaaa(saldo.data)}: ${brl(saldo.saldo)}.`;
      if (deHoje > 0) {
        const depois = saldo.saldo - deHoje;
        t += `\nDepois dos boletos de hoje (${brl(deHoje)}), fica ${brl(depois)}.` + (depois < 0 ? "\nAtenção: não cobre os pagamentos de hoje." : "");
      }
      return t;
    }

    default:
      return "";
  }
}
