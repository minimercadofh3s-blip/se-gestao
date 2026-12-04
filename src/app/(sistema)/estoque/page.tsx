// Estoque: ainda a construir.
import { Ico } from "@/components/Icone";
import { Pill, Titulo } from "@/components/ui";

const ITENS = ["Estoque parado há mais de 3 meses", "Inventário rotativo por setor", "Entrada de mercadoria integrada ao retaguarda", "Controle de ovos e perecíveis"];

export default function Estoque() {
  return (
    <>
      <Titulo titulo="Estoque" sub="Posição, giro e inventário" extra={<Pill tipo="p-info">Etapa 3</Pill>} />
      <div className="card">
        <div className="soon">
          <div style={{ display: "flex", justifyContent: "center" }}><Ico nome="box" /></div>
          <h3>Módulo em desenvolvimento</h3>
          Previsto para a terceira etapa do projeto.
          <ul>{ITENS.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      </div>
    </>
  );
}
