/**
 * Tiny logger. Production builds stay silent unless `window.__CT_DEBUG__` is
 * explicitly set (used by the local test harness).
 */
function isDebugEnabled(): boolean {
  try {
    return (globalThis as { __CT_DEBUG__?: boolean }).__CT_DEBUG__ === true;
  } catch {
    return false;
  }
}

export const logger = {
  debug(...args: unknown[]): void {
    if (isDebugEnabled()) console.debug('[ClickTranslate]', ...args);
  },
  warn(...args: unknown[]): void {
    if (isDebugEnabled()) console.warn('[ClickTranslate]', ...args);
  },
  error(...args: unknown[]): void {
    if (isDebugEnabled()) console.error('[ClickTranslate]', ...args);
  },
};
