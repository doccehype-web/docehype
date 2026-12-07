'use client';
// Avisa o servidor de cada página vista (analytics próprio, sem cookie).
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function VisitBeacon() {
  const path = usePathname();
  const last = useRef('');
  useEffect(() => {
    if (last.current === path) return;
    const first = !last.current;
    last.current = path;
    const body = JSON.stringify({ path, ref: first ? document.referrer : '', utm: first ? new URLSearchParams(window.location.search).get('utm_source') ?? '' : '' });
    fetch('/api/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}
