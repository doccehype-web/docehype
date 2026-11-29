'use client';
import Link from 'next/link';
import { useState } from 'react';
import { responsive } from '@/lib/img';

const SIZES = '(max-width: 760px) 56vw, (max-width: 1000px) 33vw, 300px';

/** Foto do cartão de produto. A segunda foto só é baixada quando alguém passa o mouse (poupa dados no celular). */
export function PcardImages({ href, image, image2 }: { href: string; image: string; image2?: string | null }) {
  const [hover, setHover] = useState(false);
  return (
    <Link href={href} className="pcard-img" tabIndex={-1} aria-hidden onPointerEnter={() => image2 && setHover(true)}>
      <img {...responsive(image, SIZES)} alt="" loading="lazy" decoding="async" />
      {image2 && hover && <img className="alt" {...responsive(image2, SIZES)} alt="" decoding="async" />}
    </Link>
  );
}
