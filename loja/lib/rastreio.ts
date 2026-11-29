// Link para acompanhar o objeto. O Melhor Rastreio (do próprio Melhor Envio) é público, gratuito e reconhece a
// transportadora pelo código (Correios, Jadlog, Loggi...). Verificado abrindo o link com um código de exemplo.
export function trackingUrl(code: string) {
  return `https://melhorrastreio.com.br/rastreio/${encodeURIComponent(code.trim())}`;
}
