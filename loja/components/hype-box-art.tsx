import { useId } from 'react';
import { colorOf } from '@/lib/hypebox-shared';

const INK = '#24130a';
const star = (x: number, y: number, s: number, fill: string) => (
  <path key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M0-14 4-4 14 0 4 4 0 14-4 4-14 0-4-4Z" fill={fill} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
);
const candy = (x: number, y: number, rot: number, fill: string) => (
  <g key={`c${x}${y}`} transform={`translate(${x} ${y}) rotate(${rot})`} stroke={INK} strokeWidth={3} strokeLinejoin="round">
    <path d="M-13 0-25-9v18Z M13 0 25-9v18Z" fill={fill} />
    <ellipse rx={15} ry={10} fill={fill} />
    <path d="M-6-5q6 5 0 10" fill="none" strokeLinecap="round" opacity={0.55} />
  </g>
);

/** A caixa-surpresa em desenho cartoon: contorno grosso, sombra dura, laço, "?" e brilhos. */
export function HypeBoxArt({ color = 'sun', className, label }: { color?: string; className?: string; label?: string }) {
  const c = colorOf(color);
  const bow = color === 'tomato' ? '#ffbe2e' : '#d4330a';
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 260 240" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <defs>
        <pattern id={`ck${id}`} width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#fff7e6" /><rect width="12" height="12" fill={c.dark} /><rect x="12" y="12" width="12" height="12" fill={c.dark} />
        </pattern>
      </defs>
      <ellipse cx="130" cy="226" rx="96" ry="9" fill={INK} opacity="0.22" />
      {/* sombra dura */}
      <g transform="translate(9 9)" fill={INK}><rect x="44" y="104" width="172" height="110" rx="10" /><rect x="32" y="72" width="196" height="44" rx="10" /></g>
      {/* corpo */}
      <rect x="44" y="104" width="172" height="110" rx="10" fill={c.bg} stroke={INK} strokeWidth="6" />
      <rect x="50" y="190" width="160" height="18" fill={`url(#ck${id})`} stroke={INK} strokeWidth="3" />
      <rect x="112" y="104" width="36" height="110" fill="#fff7e6" stroke={INK} strokeWidth="6" />
      {/* tampa */}
      <rect x="32" y="72" width="196" height="44" rx="10" fill={c.bg} stroke={INK} strokeWidth="6" />
      <path d="M44 84h172" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.45" />
      <rect x="112" y="72" width="36" height="44" fill="#fff7e6" stroke={INK} strokeWidth="6" />
      {/* laço */}
      <path d="M130 70C108 18 54 22 68 58c6 14 44 16 62 12Z" fill={bow} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <path d="M130 70c22-52 76-48 62-12-6 14-44 16-62 12Z" fill={bow} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <circle cx="130" cy="68" r="13" fill={bow} stroke={INK} strokeWidth="6" />
      {/* selo "?" */}
      <circle cx="130" cy="156" r="31" fill="#fffdf7" stroke={INK} strokeWidth="6" />
      <text x="130" y="171" textAnchor="middle" fontSize="46" fill="#d4330a" stroke={INK} strokeWidth="2" paintOrder="stroke" style={{ fontFamily: 'var(--display), Arial Rounded MT Bold, sans-serif' }}>?</text>
      {/* brilhos e doces */}
      {star(30, 46, 1.1, '#ffbe2e')}{star(228, 100, 0.9, '#fff7e6')}{star(222, 34, 1.3, '#ffbe2e')}{star(22, 176, 0.8, '#fff7e6')}
      {candy(228, 172, 18, '#ff8fab')}{candy(32, 114, -22, '#7fd8b5')}
    </svg>
  );
}

/** Imagem da box (enviada ou padrão em /brand). Sem imagem, cai no desenho SVG na cor do tamanho. */
export function BoxPic({ image, color, className, label }: { image?: string; color?: string; className?: string; label?: string }) {
  if (image) return <img src={image} alt={label ?? ''} className={className} width={1200} height={800} loading="lazy" decoding="async" />;
  return <HypeBoxArt color={color} className={className} label={label} />;
}

