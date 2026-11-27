'use client';
import { useEffect, useRef } from 'react';

/** Filtros: abertos no computador, recolhidos no celular para os produtos aparecerem primeiro. */
export function FilterDetails({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (window.matchMedia('(min-width: 761px)').matches && ref.current) ref.current.open = true;
  }, []);
  return <details ref={ref}>{children}</details>;
}
