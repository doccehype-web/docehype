export type InstallmentRules = { installmentsFree: string; installmentsMax: string; installmentMin: string };

/** Parcelas acima de "installmentsFree" têm juros calculados pelo Mercado Pago na hora do pagamento. */
export function installmentOptions(total: number, s: InstallmentRules) {
  const free = Number(s.installmentsFree), max = Number(s.installmentsMax), min = Number(s.installmentMin);
  const out: { n: number; value: number; interestFree: boolean }[] = [];
  for (let n = 1; n <= max; n++) {
    if (n > 1 && total / n < min) break;
    out.push({ n, value: Math.ceil(total / n), interestFree: n <= free });
  }
  return out;
}

export const bestInterestFree = (total: number, s: InstallmentRules) =>
  installmentOptions(total, s).filter((o) => o.interestFree).pop();
