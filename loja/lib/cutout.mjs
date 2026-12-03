// Remove o fundo branco de uma foto de produto (apenas o branco ligado às bordas,
// preservando o branco que faz parte da embalagem). Usado nos banners.
import sharp from 'sharp';

/**
 * @param {Buffer} input
 * @param {{ threshold?: number }} [options]
 * @returns {Promise<Buffer>} webp com fundo transparente, já sem margens
 */
export async function cutout(input, { threshold = 232 } = {}) {
  const { data, info } = await sharp(input).rotate().resize({ width: 1100, height: 1100, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const isBackground = (p) => {
    const i = p * 4;
    if (data[i + 3] < 10) return true;
    const min = Math.min(data[i], data[i + 1], data[i + 2]), max = Math.max(data[i], data[i + 1], data[i + 2]);
    return min >= threshold && max - min <= 20;
  };
  const bg = new Uint8Array(w * h);
  const stack = [];
  const visit = (p) => { if (!bg[p] && isBackground(p)) { bg[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
  // Mantém só o(s) objeto(s) principal(is): descarta respingos soltos (marca d'água, sombra).
  const label = new Int32Array(w * h);
  const sizes = [0];
  for (let start = 0; start < w * h; start++) {
    if (bg[start] || label[start]) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id; stack.push(start);
    while (stack.length) {
      const p = stack.pop(), x = p % w;
      size++;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && !bg[q] && !label[q]) { label[q] = id; stack.push(q); }
      }
    }
    sizes.push(size);
  }
  const biggest = Math.max(...sizes);
  for (let p = 0; p < w * h; p++) if (bg[p] || sizes[label[p]] < biggest * 0.04) data[p * 4 + 3] = 0;
  // Suaviza a borda do recorte.
  const alpha = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) alpha[p] = data[p * 4 + 3];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (!alpha[p]) continue;
    const out = !alpha[p - 1] + !alpha[p + 1] + !alpha[p - w] + !alpha[p + w];
    if (out) data[p * 4 + 3] = Math.round(alpha[p] * (1 - out * 0.2));
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return sharp(png).trim({ threshold: 1 }).webp({ quality: 92, alphaQuality: 100 }).toBuffer();
}

/**
 * Ilustração com fundo PRETO chapado (ex.: arte gerada por IA): torna transparente só o preto
 * ligado às bordas. O preto "de dentro" do desenho (óculos, contornos) é preservado.
 * @param {Buffer} input
 * @param {{ maxWidth?: number, threshold?: number }} [options]
 * @returns {Promise<Buffer>} webp com transparência, mesma proporção da arte original
 */
export async function blackBackgroundToAlpha(input, { maxWidth = 1200, threshold = 14 } = {}) {
  const { data, info } = await sharp(input).rotate().resize({ width: maxWidth, withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const isBlack = (p) => { const i = p * 4; return data[i + 3] < 10 || Math.max(data[i], data[i + 1], data[i + 2]) <= threshold; };
  const bg = new Uint8Array(w * h);
  const stack = [];
  const visit = (p) => { if (!bg[p] && isBlack(p)) { bg[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
  // "Buracos" pretos grandes na metade de baixo (ex.: vão entre as pernas de um personagem) também são fundo.
  // Traços de contorno e os óculos são pequenos ou ficam mais acima, então não entram.
  const dark = (p) => Math.max(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) <= threshold;
  const seen = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (bg[start] || seen[start] || !dark(start)) continue;
    const comp = [start];
    seen[start] = 1;
    let sumY = 0;
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % w;
      sumY += (p - x) / w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && !bg[q] && !seen[q] && dark(q)) { seen[q] = 1; comp.push(q); }
      }
    }
    if (comp.length > w * h * 0.008 && sumY / comp.length > h * 0.5) for (const p of comp) bg[p] = 1;
  }
  for (let p = 0; p < w * h; p++) if (bg[p]) data[p * 4 + 3] = 0;
  // Borda suave: o pixel vizinho do fundo removido fica um pouco translúcido (sem serrilhado nem halo preto).
  const edge = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (!bg[p] && (bg[p - 1] || bg[p + 1] || bg[p - w] || bg[p + w])) edge.push(p);
  }
  for (const p of edge) {
    const i = p * 4;
    // quanto mais escuro (mais perto do fundo), mais transparente
    const lum = Math.max(data[i], data[i + 1], data[i + 2]);
    data[i + 3] = Math.max(60, Math.min(255, Math.round(((lum - threshold) / 60) * 255)));
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return sharp(png).webp({ quality: 88, alphaQuality: 100 }).toBuffer();
}

/**
 * Foto do catálogo antigo: corta antes a bandeira do país e a marca d'água dos cantos.
 * `crop` (frações 0 a 1: left, top, width, height) troca o corte padrão; útil para produtos altos
 * (latas) que o corte padrão deixaria sem o topo e sem o fundo.
 */
export async function cutoutCatalogPhoto(file, { crop, ...options } = {}) {
  const { width, height } = await sharp(file).metadata();
  const c = crop ?? { left: 0.06, top: 0.125, width: 0.88, height: 0.74 };
  const core = await sharp(file).extract({
    left: Math.round(width * c.left), top: Math.round(height * c.top), width: Math.round(width * c.width), height: Math.round(height * c.height),
  }).toBuffer();
  return cutout(core, options);
}
