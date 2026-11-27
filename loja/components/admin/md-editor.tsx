'use client';
// Editor de texto com formatação (Markdown). Com "media", permite YouTube, Instagram, imagem e vídeo.
import { useRef, useState } from 'react';
import { AtSign, Film, ImagePlus, Play } from 'lucide-react';
import { isVideoUrl, parseInstagram, parseYoutube } from '@/lib/embeds';

const TOOLS: [string, string, string, string][] = [
  ['Título', '\n## ', '', 'Título da seção'], ['Subtítulo', '\n### ', '', 'Subtítulo'], ['Negrito', '**', '**', 'texto'],
  ['Itálico', '*', '*', 'texto'], ['Lista', '\n- ', '', 'item'], ['Link', '[', '](https://)', 'texto do link'],
];
type Kind = 'youtube' | 'instagram';

export function MarkdownEditor({ name, defaultValue = '', rows = 14, label, media }: { name: string; defaultValue?: string; rows?: number; label: string; media?: boolean }) {
  const [value, setValue] = useState(defaultValue);
  const [asking, setAsking] = useState<Kind | null>(null);
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  function apply(before: string, after: string, placeholder: string) {
    const el = ref.current!;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = value.slice(a, b) || placeholder;
    setValue(value.slice(0, a) + before + sel + after + value.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, a + before.length + sel.length); });
  }
  /** Insere um bloco em linha própria, na posição do cursor. */
  function insert(block: string) {
    const at = ref.current?.selectionEnd ?? value.length;
    setValue((v) => `${v.slice(0, at).replace(/\n*$/, '')}\n\n${block}\n\n${v.slice(at).replace(/^\n*/, '')}`);
  }
  function addLink() {
    const url = link.trim();
    const ok = asking === 'youtube' ? parseYoutube(url) : parseInstagram(url);
    if (!ok) { setStatus(asking === 'youtube' ? 'Esse não parece um link de vídeo do YouTube.' : 'Use o link de uma publicação ou reel do Instagram.'); return; }
    insert(url);
    setAsking(null); setLink(''); setStatus('Mídia adicionada. Ela aparece como player no post.');
  }
  async function upload(file: File) {
    setStatus(`Enviando ${file.name}...`);
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/admin/upload', { method: 'POST', body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      insert(isVideoUrl(json.url) ? json.url : `![Descreva a imagem](${json.url})`);
      setStatus('Arquivo enviado e inserido no texto. Salve o post.');
    } catch (e) { setStatus((e as Error).message || 'Falha no envio.'); }
  }
  const choose = (accept: string) => { picker.current!.accept = accept; picker.current!.click(); };

  return (
    <div className="field">
      <label htmlFor={`md-${name}`}>{label}</label>
      <div className="row" style={{ marginBottom: 8 }}>
        {TOOLS.map(([t, b, a, p]) => <button type="button" key={t} className="btn btn-sm btn-cream" onClick={() => apply(b, a, p)}>{t}</button>)}
        {media && (<>
          <button type="button" className="btn btn-sm btn-white" onClick={() => { setAsking('youtube'); setStatus(''); }}><Play className="ic" aria-hidden /> YouTube</button>
          <button type="button" className="btn btn-sm btn-white" onClick={() => { setAsking('instagram'); setStatus(''); }}><AtSign className="ic" aria-hidden /> Instagram</button>
          <button type="button" className="btn btn-sm btn-white" onClick={() => choose('image/*')}><ImagePlus className="ic" aria-hidden /> Enviar imagem</button>
          <button type="button" className="btn btn-sm btn-white" onClick={() => choose('video/mp4,video/webm')}><Film className="ic" aria-hidden /> Enviar vídeo</button>
          <input ref={picker} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
        </>)}
      </div>
      {asking && (
        <div className="row" style={{ marginBottom: 8 }}>
          <input aria-label="Link da mídia" placeholder={asking === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://www.instagram.com/reel/...'} value={link}
            onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} />
          <button type="button" className="btn btn-sm" onClick={addLink}>Inserir</button>
          <button type="button" className="btn btn-sm btn-white" onClick={() => setAsking(null)}>Cancelar</button>
        </div>
      )}
      <p className="muted" role="status" style={{ fontSize: '.82rem' }}>{status || (media ? 'Dica: um link do YouTube ou Instagram sozinho em uma linha vira player.' : '')}</p>
      <textarea id={`md-${name}`} ref={ref} name={name} rows={rows} value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );
}
