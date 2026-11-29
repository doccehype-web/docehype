'use client';
import { useState } from 'react';

const EMOJIS = [
  '🍬', '🍭', '🍫', '🍪', '🍩', '🍰', '🧁', '🥧', '🍮', '🍯', '🍿', '🥨', '🥜', '🌰', '🍦', '🍧', '🍨', '🍡', '🍘', '🍙',
  '🍜', '🍣', '🍱', '🥮', '🥠', '🍥', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🍗', '🥓', '🧀', '🍞', '🥐', '🌶️', '🥤', '🧃',
  '🧋', '☕', '🍵', '🥛', '🍹', '🍸', '🍺', '🍾', '🧊', '🫧', '⚡', '🔥', '⭐', '🌟', '✨', '🎁', '🎉', '🎂', '🛒', '🏷️',
  '🍓', '🍒', '🍑', '🍋', '🍇', '🍉', '🍌', '🍍', '🥭', '🍎', '🍏', '🥝', '🍊', '🥥', '🌍', '🌎', '🌏', '🇯🇵', '🇰🇷', '🇺🇸',
  '🇩🇪', '🇨🇳', '🇬🇧', '🇫🇷', '🇨🇭', '🇧🇷', '🧸', '🐻', '🐼', '🦄', '👑', '💎', '❤️', '💜', '💙', '🚀',
];

/** Campo de emoji: digite/cole o seu ou toque em um da lista. */
export function EmojiField({ name = 'emoji', defaultValue = '🍬', id = 'emoji' }: { name?: string; defaultValue?: string; id?: string }) {
  const [v, setV] = useState(defaultValue);
  return (
    <div className="field emojifield">
      <label htmlFor={id}>Emoji</label>
      <div className="emojifield-row">
        <span className="emojifield-preview" aria-hidden>{v || '🍬'}</span>
        <input id={id} name={name} value={v} onChange={(e) => setV(e.target.value)} maxLength={16} autoComplete="off" aria-describedby={`${id}-hint`} />
      </div>
      <div className="emojifield-grid" role="group" aria-label="Escolher emoji">
        {EMOJIS.map((e) => <button key={e} type="button" className={v === e ? 'on' : ''} onClick={() => setV(e)} aria-label={`Usar ${e}`}>{e}</button>)}
      </div>
      <small id={`${id}-hint`} className="muted">Toque em um emoji ou digite o seu (no Windows: tecla Windows + ponto).</small>
    </div>
  );
}
