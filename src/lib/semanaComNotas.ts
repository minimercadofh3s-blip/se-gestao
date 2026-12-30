// Junta às semanas da planilha (abas SEMANA) as notas fiscais marcadas como "Chegou" no site.
// A nota entra no dia em que você deu o "Chegou" e as parcelas entram em "Vence na semana seguinte".
// Se a mesma compra já estiver anotada na aba SEMANA, a nota não entra (não conta duas vezes).
import { mais, type SemanaCompras } from "@/lib/planilhas/lerSemana";
import { semCusto, mesmoFornecedor, naSemana, notaAVista } from "@/lib/conferirNotas";
import { proximoDiaUtil } from "@/lib/datas";
import type { NotaTela } from "@/lib/notas";

const diaBrasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Segunda-feira da semana da data. */
const segundaDe = (d: string) => mais(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));

function semanaVazia(segunda: string): SemanaCompras {
  return { aba: "Notas do site", segunda, dias: Array.from({ length: 6 }, (_, k) => ({ data: mais(segunda, k), compras: [] })), vence: Array.from({ length: 6 }, (_, k) => ({ data: mais(segunda, 7 + k), itens: [] })) };
}

export type BoletoSemana = { id: string; fornecedor: string; documento: string; vencimento: string; valor: number; pago: boolean };

/** `boletos`: os boletos lançados no site; os da nota (mesmo número e fornecedor) valem no lugar das parcelas do XML. */
/** Compra paga no Pix reconhecida na conciliação do banco (ex.: Ceasa): entra no dia em que foi paga.
 *  Também a compra de mercadoria lançada à mão em Boletos (`site`): entra no dia em que foi lançada. */
export type CompraDoBanco = { fornecedor: string; valor: number; data: string; site?: { forma: string; vencimento: string; id?: string } };

export function semanasComNotas(planilha: SemanaCompras[], notas: NotaTela[], boletos: BoletoSemana[] = [], doBanco: CompraDoBanco[] = []): SemanaCompras[] {
  const semanas = planilha.map((s) => ({ ...s, dias: s.dias.map((d) => ({ ...d, compras: [...d.compras] })), vence: s.vence.map((d) => ({ ...d, itens: [...d.itens] })) }));
  const compras = planilha.flatMap((s) => s.dias.flatMap((d) => d.compras.map((c) => ({ data: d.data, fornecedor: c.fornecedor, valor: c.valor }))));
  const pegar = (segunda: string) => {
    let s = semanas.find((x) => x.segunda === segunda);
    if (!s) { s = semanaVazia(segunda); semanas.push(s); }
    return s;
  };
  for (const n of notas) {
    if (n.situacao !== "chegou" || n.cancelada || semCusto(n) || !n.conferidaEm) continue;
    let dia = diaBrasilia(n.conferidaEm);
    if (new Date(dia + "T12:00:00Z").getUTCDay() === 0) dia = mais(dia, -1); // domingo entra no sábado
    const nome = n.nome ?? (n.fantasia || n.emitente);
    const bols = boletos.filter((b) => b.documento === n.numero && (b.fornecedor.toUpperCase() === nome.toUpperCase() || mesmoFornecedor(n, b.fornecedor)))
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const parcelas = bols.length ? bols.map((b) => ({ vencimento: b.vencimento, valor: b.valor })) : n.parcelas;
    const aVista = !bols.length && notaAVista(n);
    const site = { chave: n.chave, valorNota: n.valor, chegou: dia, emissao: n.emissao, boletos: bols.map(({ id, vencimento, valor, pago }) => ({ id, vencimento, valor, pago })), semBoleto: !parcelas.length && !aVista };
    // O site já escreveu essa compra na aba SEMANA ("(NF 123 · site)"): a linha da planilha ganha o ajuste do site
    const marca = `(NF ${n.numero} · site)`;
    const naPlanilha = semanas.flatMap((x) => x.dias.flatMap((d) => d.compras)).find((c) => c.fornecedor.includes(marca));
    if (naPlanilha) { naPlanilha.site = site; naPlanilha.nota = n.numero; continue; }
    if (naSemana(n, compras)) continue;
    const s = pegar(segundaDe(dia));
    // Desconto do fornecedor no boleto: a compra vale o que vai ser pago (total dos boletos), não o valor cheio da nota
    const totalBoletos = Math.round(bols.reduce((t, b) => t + b.valor, 0) * 100) / 100;
    const valor = bols.length && totalBoletos < n.valor - 0.005 ? totalBoletos : n.valor;
    s.dias[diasEntre(s.segunda, dia)]?.compras.push({
      fornecedor: nome, valor, nota: n.numero, aVista,
      venc: parcelas.length ? parcelas.map((p) => p.vencimento.slice(8, 10) + "/" + p.vencimento.slice(5, 7)).join(", ")
        : aVista ? n.formas.join(", ") : n.completa ? "? (toque para informar)" : "? (aguardando a nota completa)",
      site,
    });
    // Parcelas: no dia em que serão pagas, na semana anterior (bloco "Vence na semana seguinte")
    for (const p of parcelas) {
      const pagar = proximoDiaUtil(p.vencimento);
      const w = pegar(mais(segundaDe(pagar), -7));
      w.vence[diasEntre(mais(w.segunda, 7), pagar)]?.itens.push({ fornecedor: nome, valor: p.valor, nota: n.numero });
    }
  }
  // Compras reconhecidas no extrato do banco (Ceasa e outros Pix): no dia em que aconteceram, se a aba SEMANA ainda não tem
  for (const c of doBanco) {
    let dia = c.data;
    if (new Date(dia + "T12:00:00Z").getUTCDay() === 0) dia = mais(dia, -1); // domingo entra no sábado
    // Já está na aba SEMANA: mesmo valor (±1 dia), o Ceasa do dia somado numa linha "CEASA", ou o mesmo fornecedor
    // no mesmo dia (compra em parcelas vai numa linha só, com o total).
    const palavra = (f: string) => f.trim().toUpperCase().split(/[\s·(]+/)[0] ?? "";
    const ceasa = /CEASA/i.test(c.fornecedor);
    const ja = compras.some((x) => (Math.abs(x.valor - c.valor) < 0.011 && Math.abs(diasEntre(x.data, dia)) <= 1)
      || (x.data === dia && (ceasa ? /^CEASA\b/i.test(x.fornecedor.trim()) : !!palavra(c.fornecedor) && palavra(x.fornecedor) === palavra(c.fornecedor))));
    if (ja) continue;
    const s = pegar(segundaDe(dia));
    if (!c.site) {
      s.dias[diasEntre(s.segunda, dia)]?.compras.push({ fornecedor: c.fornecedor + " (banco)", valor: c.valor, aVista: true, venc: "Pix" });
      continue;
    }
    // Lançada em Boletos: à vista (dinheiro, Pix, sangria ou boleto do mesmo dia) ou com vencimento na semana seguinte
    const pagar = proximoDiaUtil(c.site.vencimento);
    const aVista = c.site.forma !== "Boleto" || pagar <= dia;
    s.dias[diasEntre(s.segunda, dia)]?.compras.push({ fornecedor: c.fornecedor, valor: c.valor, aVista,
      venc: aVista ? c.site.forma : c.site.vencimento.slice(8, 10) + "/" + c.site.vencimento.slice(5, 7),
      manual: c.site.id ? { id: c.site.id, dia: c.data } : undefined });
    if (!aVista) {
      const w = pegar(mais(segundaDe(pagar), -7));
      w.vence[diasEntre(mais(w.segunda, 7), pagar)]?.itens.push({ fornecedor: c.fornecedor, valor: c.valor });
    }
  }
  return semanas.sort((a, b) => a.segunda.localeCompare(b.segunda));
}
