import "server-only";
// Teto de compras da loja (regra da planilha Fluxo Semanal): esta semana, a próxima e o pedido de hoje.
import { boletosDaLoja, fechamentosDaLoja, type Loja } from "./dados";
import { somarDias } from "./datas";
import { segundaDa } from "./capacidade";
import { roteirosDaLoja } from "./planilhas/teto";
import { pedidoDeHoje, tetoDaSemana, type PedidoHoje, type TetoSemana } from "./tetoCompras";

export type TetoDaLoja = { esta: TetoSemana; proxima: TetoSemana; pedido: PedidoHoje; pedidoSemana: TetoSemana; roteiroErro?: string };

export async function tetoDaLoja(loja: Pick<Loja, "id" | "cnpj">, hoje: string): Promise<TetoDaLoja> {
  const seg = segundaDa(hoje), prox = somarDias(seg, 7);
  const desde = `${hoje.slice(0, 7)}-01`;
  const [fechamentos, boletos, r] = await Promise.all([
    fechamentosDaLoja(loja.id, somarDias(desde, -45), hoje).catch(() => []),
    boletosDaLoja(loja.id, seg, somarDias(seg, 27)).catch(() => []),
    roteirosDaLoja(loja.cnpj, hoje).catch(() => null),
  ]);
  const base = { hoje, fechamentos, boletos, roteiros: r?.roteiros ?? [] };
  const esta = tetoDaSemana({ ...base, ini: seg });
  const proxima = tetoDaSemana({ ...base, ini: prox });
  const pedido = pedidoDeHoje(base);
  const pedidoSemana = pedido.semana === seg ? esta : pedido.semana === prox ? proxima : tetoDaSemana({ ...base, ini: pedido.semana });
  return { esta, proxima, pedido, pedidoSemana, roteiroErro: r?.erro ?? (r ? undefined : "Planilha Teto de Gasto não encontrada.") };
}
