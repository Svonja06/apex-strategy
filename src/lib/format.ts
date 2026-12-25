/** Display formatting helpers. */

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

/** 94.512 -> "1:34.512" */
export function formatLapTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--';
  const sign = seconds < 0 ? '-' : '';
  const s = Math.abs(seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${sign}${m}:${rest.toFixed(3).padStart(6, '0')}`;
}

/** 5582.41 -> "1:33:02.410" */
export function formatRaceTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--';
  const sign = seconds < 0 ? '-' : '';
  const s = Math.abs(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s - h * 3600) / 60);
  const rest = s - h * 3600 - m * 60;
  const secs = rest.toFixed(3).padStart(6, '0');
  return h > 0 ? `${sign}${h}:${pad(m, 2)}:${secs}` : `${sign}${m}:${secs}`;
}

/** Signed seconds with fixed decimals: "+1.234s" */
export function formatDelta(seconds: number, decimals = 3, unit = 's'): string {
  if (!Number.isFinite(seconds)) return '--';
  const v = Math.abs(seconds) < 0.5 * 10 ** -decimals ? 0 : seconds;
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(decimals)}${unit}`;
}

export function formatPercent(p: number, decimals = 1): string {
  if (!Number.isFinite(p)) return '--';
  return `${(p * 100).toFixed(decimals)}%`;
}

export function formatNumber(n: number, decimals = 1): string {
  if (!Number.isFinite(n)) return '--';
  return n.toFixed(decimals);
}
