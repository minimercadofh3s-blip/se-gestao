import { FormularioEntrada } from "@/components/FormularioEntrada";
import { supabaseConfigurado } from "@/lib/supabase/config";

export const metadata = { title: "Entrar · SE Gestão" };

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const { erro } = await searchParams;
  return (
    <div className="entrada">
      <div className="entrada-caixa">
        <div className="logo" style={{ justifyContent: "center", marginBottom: 22 }}>
          <div className="m">SE</div>
          <div><b>SE Gestão</b><small>Gestão do seu mercado</small></div>
        </div>
        {supabaseConfigurado ? (
          <FormularioEntrada erroLink={erro === "link"} />
        ) : (
          <div className="aviso">
            <b>Falta ligar o site ao banco de dados.</b>
            <p>Crie o arquivo <code>.env.local</code> na pasta do projeto com o endereço e a chave pública do Supabase (veja o arquivo <code>.env.example</code>) e ligue o site de novo.</p>
          </div>
        )}
      </div>
    </div>
  );
}
