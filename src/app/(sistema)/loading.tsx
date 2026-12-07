// Aparece na hora em que se troca de aba, enquanto a página nova é montada com os dados da loja.
export default function Carregando() {
  return (
    <div className="carregando" role="status" aria-live="polite">
      <div className="carregando-topo"><i className="abrindo grande" /> <span>Abrindo…</span></div>
      <div className="grid">
        <div className="card c4 esq" /><div className="card c4 esq" /><div className="card c4 esq" />
        <div className="card c12 esq alto" />
      </div>
    </div>
  );
}
