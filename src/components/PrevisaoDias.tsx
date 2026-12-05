// Banco › Previsão: um dia por linha, todas as colunas à vista (sem rolar para o lado). No celular vira cartão de 2 linhas.
import { Pill } from "@/components/ui";
import { brl } from "@/lib/formato";
import { ddmm, diaUtil } from "@/lib/datas";
import type { DiaPrevisao } from "@/lib/previsao";

const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const sem = (d: string) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];

export function PrevisaoDias({ dias, hoje }: { dias: DiaPrevisao[]; hoje: string }) {
  return (
      <div className="prev">
        <div className="prev-l prev-h">
          <span>Dia</span><span className="n prev-x">Débito</span><span className="n prev-x">Crédito + vale</span><span className="n prev-x">Pix</span>
          <span className="n prev-d">Entradas</span><span className="n prev-x">Boletos</span><span className="n prev-x">Fixas</span><span className="n prev-x">Outras</span>
          <span className="n prev-d">Saídas</span><span className="n">Saldo</span>
        </div>
        {dias.map((r) => {
          const v = (x: number) => (x ? brl(x) : "—");
          const det = (partes: [string, number][]) => partes.filter(([, x]) => x).map(([t, x]) => `${t} ${brl(x)}`).join(" · ");
          const ent = det([["débito", r.debito], ["créd+vale", r.creditoVale], ["pix", r.pix]]);
          const sai = det([["boletos", r.boletos], ["fixas", r.fixas], ["outras", r.outras]]);
          return (
            <div key={r.data} className={`prev-l${r.data === hoje ? " prev-hoje" : ""}${diaUtil(r.data) ? "" : " prev-fds"}`}>
              <span className="prev-dia"><b>{ddmm(r.data)}</b> <span className="s">{sem(r.data)}{r.estimado ? " · estimado" : ""}{r.data === hoje ? " · hoje" : ""}</span></span>
              <span className="n prev-x">{v(r.debito)}</span>
              <span className="n prev-x">{v(r.creditoVale)}</span>
              <span className="n prev-x">{v(r.pix)}</span>
              <span className="n prev-d prev-ok">+{brl(r.entradas)}</span>
              <span className="n prev-x">{v(r.boletos)}</span>
              <span className="n prev-x">{v(r.fixas)}</span>
              <span className="n prev-x">{v(r.outras)}</span>
              <span className="n prev-d prev-bad">{r.saidas ? "−" + brl(r.saidas) : "—"}</span>
              <span className="n prev-s"><Pill tipo={r.saldo < 0 ? "p-bad" : "p-ok"}>{brl(r.saldo)}</Pill></span>
              <span className="prev-m">
                <span><b className="prev-ok">Entra +{brl(r.entradas)}</b>{ent && <span className="s"> ({ent})</span>}</span>
                <span><b className="prev-bad">Sai {r.saidas ? "−" + brl(r.saidas) : "—"}</b>{sai && <span className="s"> ({sai})</span>}</span>
              </span>
            </div>
          );
        })}
      </div>
  );
}
