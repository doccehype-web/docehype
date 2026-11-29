// Link para acompanhar o objeto. Código dos Correios (AA123456789BR) abre o rastreio dos Correios;
// os demais (Jadlog, Loggi etc.) abrem a busca pública do Melhor Envio.
export const isCorreiosCode = (code: string) => /^[A-Z]{2}\d{9}[A-Z]{2}$/i.test(code.trim());

export function trackingUrl(code: string) {
  const c = encodeURIComponent(code.trim());
  return isCorreiosCode(code) ? `https://rastreamento.correios.com.br/app/index.php?objetos=${c}` : `https://melhorenvio.com.br/rastreio/${c}`;
}
