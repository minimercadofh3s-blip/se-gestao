import "server-only";
// Teto de compras da loja (regra da planilha Fluxo Semanal): esta semana, a próxima e o pedido de hoje.
import { boletosDaLoja, fechamentosDaLoja, type Loja } from "./dados";
import { somarDias } from "./datas";
import { segundaDa } from "./capacidade";
import { fixasDaLoja, mediasDasFixas, type FixaMedia } from "./fixasSemana";
import { pedidoDeHoje, tetoDaSemana, type PedidoHoje, type TetoSemana } from "./tetoCompras";

export type TetoDaLoja = { esta: TetoSemana; proxima: TetoSemana; pedido: PedidoHoje; pedidoSemana: TetoSemana; fixas: FixaMedia[] };

export async function tetoDaLoja(loja: Pick<Loja, "id" | "cnpj">, hoje: string): Promise<TetoDaLoja> {
  const seg = segundaDa(hoje), prox = somarDias(seg, 7);
  const desde = `${hoje.slice(0, 7)}-01`;
  const [fechamentos, boletos] = await Promise.all([
    fechamentosDaLoja(loja.id, somarDias(desde, -45), hoje).catch(() => []),
    // Desde 2 meses antes (boletosDaLoja já recua 40 dias: −22 −40 = −62, o tamanho máximo de 2 meses): a média das fixas sai dessas notas.
    boletosDaLoja(loja.id, somarDias(desde, -22), somarDias(seg, 27)).catch(() => []),
  ]);
  const fixas = mediasDasFixas(fixasDaLoja(loja.cnpj), boletos, hoje);
  const base = { hoje, fechamentos, boletos, fixas };
  const esta = tetoDaSemana({ ...base, ini: seg });
  const proxima = tetoDaSemana({ ...base, ini: prox });
  const pedido = pedidoDeHoje(base);
  const pedidoSemana = pedido.semana === seg ? esta : pedido.semana === prox ? proxima : tetoDaSemana({ ...base, ini: pedido.semana });
  return { esta, proxima, pedido, pedidoSemana, fixas };
}
