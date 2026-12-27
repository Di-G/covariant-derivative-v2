function gcdInt(a: number, b: number): number {
  let x = Math.abs(a), y = Math.abs(b);
  while (y !== 0) { const t = x % y; x = y; y = t; }
  return x === 0 ? 1 : x;
}

export function formatThetaPi(thetaRad: number): string {
  const twoPi = 2 * Math.PI;
  let t = thetaRad % twoPi; if (t < 0) t += twoPi;
  const ratio = t / Math.PI;
  const tol = 1e-6;
  let bestN = Math.round(ratio);
  let bestD = 1;
  let bestErr = Math.abs(ratio - bestN / bestD);
  for (let d = 1; d <= 24; d++) {
    const n = Math.round(ratio * d);
    const err = Math.abs(ratio - n / d);
    if (err + 1e-12 < bestErr) { bestErr = err; bestN = n; bestD = d; }
  }
  const g = gcdInt(bestN, bestD);
  let n = bestN / g;
  let d = bestD / g;
  if (Math.abs(ratio) < tol) { n = 0; d = 1; }
  if (Math.abs(ratio - 2) < tol) { n = 2; d = 1; }
  if (n === 0) return '0';
  if (d === 1) return n === 1 ? 'π' : `${n}π`;
  const coeff = n === 1 ? 'π' : `${n}π`;
  return `${coeff}/${d}`;
}

// Avoids showing "-0.000"
export const formatValue = (value: number) => (Math.abs(value) < 0.0005 ? 0 : value).toFixed(3);
