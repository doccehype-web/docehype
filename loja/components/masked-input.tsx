'use client';
// Campo que formata enquanto a pessoa digita (telefone, CPF, CNPJ, CEP).
// Controlado de propósito: o React 19 limpa campos não controlados depois de cada envio de formulário.
import { useState } from 'react';
import { MASKS, type MaskKind } from '@/lib/mask';

const HINTS: Record<MaskKind, { placeholder: string; inputMode: 'tel' | 'numeric'; autoComplete?: string }> = {
  phone: { placeholder: '(19) 99999-9999', inputMode: 'tel', autoComplete: 'tel' },
  cpf: { placeholder: '000.000.000-00', inputMode: 'numeric' },
  cnpj: { placeholder: '00.000.000/0000-00', inputMode: 'numeric' },
  cep: { placeholder: '00000-000', inputMode: 'numeric', autoComplete: 'postal-code' },
};

type Props = { mask: MaskKind } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'> & { defaultValue?: string };

export function MaskedInput({ mask, defaultValue = '', ...props }: Props) {
  const fn = MASKS[mask];
  const [v, setV] = useState(() => fn(defaultValue));
  return <input {...HINTS[mask]} {...props} value={v} onChange={(e) => setV(fn(e.target.value))} />;
}
