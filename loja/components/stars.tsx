// Estrelas de avaliação (cheias, meias ou vazias). Texto alternativo claro para leitor de tela.
export function Stars({ value, count, size = '1.05rem' }: { value: number; count?: number; size?: string }) {
  const v = Math.max(0, Math.min(5, value));
  return (
    <span className="rating" role="img" aria-label={`Nota ${v.toFixed(1).replace('.', ',')} de 5${count != null ? `, ${count} ${count === 1 ? 'avaliação' : 'avaliações'}` : ''}`} style={{ fontSize: size }}>
      <span className="rating-bg" aria-hidden>★★★★★</span>
      <span className="rating-fg" aria-hidden style={{ width: `${(v / 5) * 100}%` }}>★★★★★</span>
    </span>
  );
}
