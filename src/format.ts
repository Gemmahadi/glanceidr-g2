// Number formatting for GlanceIDR.
// IDR uses Indonesian conventions (dot thousands, comma decimals, jt = juta,
// M = miliar). USD uses US conventions. All output is plain ASCII-safe text
// except the ▲/▼ arrows, which the G2 firmware renders fine.

/** Compact IDR price for the 576px glasses screen, e.g. "Rp1,09 M". */
export function fmtIDR(n: number): string {
  if (!Number.isFinite(n)) return 'Rp—'
  if (n >= 1e9) return `Rp${(n / 1e9).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M`
  if (n >= 1e6) return `Rp${(n / 1e6).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} jt`
  if (n >= 1e3) return `Rp${Math.round(n).toLocaleString('id-ID')}`
  return `Rp${n.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`
}

/** Full IDR value for the phone UI, e.g. "Rp1.091.013.621". */
export function fmtIDRFull(n: number): string {
  if (!Number.isFinite(n)) return 'Rp—'
  return `Rp${Math.round(n).toLocaleString('id-ID')}`
}

/** USD price, e.g. "$59,441" or "$70.47" or "$1.00". */
export function fmtUSD(n: number): string {
  if (!Number.isFinite(n)) return '$—'
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  if (n >= 10) return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** 24h change, bare magnitude, e.g. "1,2%" / "0,9%" (Indonesian decimal comma).
 * Pair with arrow() for direction — the sign is not duplicated. */
export function fmtPct(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return `${Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** Direction arrow for a 24h change. */
export function arrow(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '–'
  return n > 0 ? '▲' : '▼'
}

/** Amount of a coin, e.g. 0,0025 / 2,5 / 100 (Indonesian decimals). */
export function fmtAmount(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('id-ID', { maximumFractionDigits: 8 })
}

/** HH:MM in the user's locale (24h). */
export function fmtTime(d: Date): string {
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })
}
