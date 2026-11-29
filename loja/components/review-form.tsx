'use client';
import { useActionState, useState } from 'react';
import { sendReview } from '@/app/actions/public';
import { Feedback } from './forms';

const LABELS = ['', 'Não gostei', 'Mais ou menos', 'Gostei', 'Gostei muito', 'Amei!'];

export function ReviewForm({ productId }: { productId: number }) {
  const [state, action, pending] = useActionState(sendReview, {});
  const [rating, setRating] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  const [fileError, setFileError] = useState('');
  if (state.ok) return <Feedback state={state} />;

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []);
    if (list.length > 3) { setFileError('Envie no máximo 3 fotos.'); e.target.value = ''; setFiles([]); return; }
    if (list.some((f) => !f.type.startsWith('image/'))) { setFileError('Só imagens (JPG, PNG, WebP).'); e.target.value = ''; setFiles([]); return; }
    if (list.some((f) => f.size > 8 * 1024 * 1024)) { setFileError('Cada foto pode ter até 8 MB.'); e.target.value = ''; setFiles([]); return; }
    setFileError(''); setFiles(list.map((f) => f.name));
  }

  return (
    <form action={action} className="card pad review-form" style={{ maxWidth: 620 }}>
      <h3 style={{ marginBottom: 10 }}>Deixe sua avaliação</h3>
      <input type="hidden" name="productId" value={productId} />
      <fieldset className="rf-stars">
        <legend>Sua nota *</legend>
        <div className="rf-pick">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= rating ? 'on' : ''}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required />
              <span aria-hidden>★</span><span className="sr-only">{n} {n === 1 ? 'estrela' : 'estrelas'}</span>
            </label>
          ))}
          <em>{LABELS[rating] || 'toque numa estrela'}</em>
        </div>
      </fieldset>
      <div className="field"><label htmlFor="r-name">Seu nome *</label><input id="r-name" name="name" required maxLength={60} autoComplete="given-name" /></div>
      <div className="field"><label htmlFor="r-text">O que achou? *</label><textarea id="r-text" name="text" required minLength={5} maxLength={800} placeholder="Sabor, textura, embalagem... conta pra gente!" /></div>
      <div className="field">
        <label htmlFor="r-photos">Fotos (opcional, até 3)</label>
        <input id="r-photos" name="photos" type="file" accept="image/*" multiple onChange={pick} />
        {files.length > 0 && <small className="muted">{files.join(', ')}</small>}
        {fileError && <small style={{ color: '#b3261e' }}>{fileError}</small>}
      </div>
      <button className="btn btn-sm" disabled={pending || !rating}>{pending ? 'Enviando...' : 'Enviar avaliação'}</button>
      <p className="muted" style={{ fontSize: '.8rem', marginTop: 8 }}>Sua avaliação (e as fotos) aparece depois que a equipe conferir.</p>
      <Feedback state={state} />
    </form>
  );
}
