export const $ = (sel, root = document) => root.querySelector(sel);
export const fmt = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));
export const pct = (x) => `${Math.round(x * 100)}%`;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function plural(n, one, many = one + 's') { return `${fmt(n)} ${n === 1 ? one : many}`; }
export function hourLabel(h) { const s = h % 12 === 0 ? 12 : h % 12; return `${s} ${h < 12 ? 'AM' : 'PM'}`; }
export class ApiError extends Error {
  constructor(message, { status = 0, kind = 'error' } = {}) { super(message); this.status = status; this.kind = kind; }
}
export const sized = (url, s) => `${url}${String(url).includes('?') ? '&' : '?'}s=${s}`;
