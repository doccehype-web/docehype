import { countryName, flagUrl, isCountry } from '@/lib/countries';

/** Bandeira em SVG do país (código ISO). Não renderiza nada se o código for vazio ou inválido. */
export function Flag({ code, height = 16, className = '' }: { code: string; height?: number; className?: string }) {
  if (!isCountry(code)) return null;
  const name = countryName(code);
  return <img src={flagUrl(code)} alt={`Bandeira: ${name}`} title={name} width={Math.round(height * 1.5)} height={height} loading="lazy" decoding="async" className={`flag ${className}`.trim()} />;
}
