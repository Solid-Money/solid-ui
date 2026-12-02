/** `$271.40`, `$1,368.18`; `—` with no number. */
export const formatStockUsd = (value: number | undefined) => {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const text = `$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return value < 0 ? `−${text}` : text;
};

/** `+$16.74` / `−$3.10`: a change, always signed. */
export const formatSignedUsd = (value: number) =>
  `${value < 0 ? '−' : '+'}${formatStockUsd(Math.abs(value))}`;

/** `+1.24%` / `−0.86%`. */
export const formatSignedPercent = (value: number, digits = 2) =>
  `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(digits)}%`;

/** `5.0412`, `2`: shares to four decimals, without trailing zeros. */
export const formatShares = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 4 });

/** `48.2M`, `9.49M`, `512K`: a dollar volume, compact. */
export const formatCompactUsd = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `$${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)}`;
