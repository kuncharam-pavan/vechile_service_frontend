import { describe, expect, it } from 'vitest';
import { TOKEN_KEY, tokenStore } from './api';

describe('tokenStore (remember me)', () => {
  it('keeps a remembered token in localStorage', () => {
    tokenStore.set('long-lived', true);
    expect(localStorage.getItem(TOKEN_KEY)).toBe('long-lived');
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(tokenStore.get()).toBe('long-lived');
    expect(tokenStore.remembered()).toBe(true);
  });

  it('keeps a session-only token in sessionStorage and drops any remembered one', () => {
    tokenStore.set('old', true);
    tokenStore.set('tab-only', false);
    expect(sessionStorage.getItem(TOKEN_KEY)).toBe('tab-only');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(tokenStore.get()).toBe('tab-only');
    expect(tokenStore.remembered()).toBe(false);
  });

  it('defaults to remembering (backward compatible)', () => {
    tokenStore.set('t');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('t');
  });

  it("prefers this tab's session token when both exist", () => {
    localStorage.setItem(TOKEN_KEY, 'shared');
    sessionStorage.setItem(TOKEN_KEY, 'mine');
    expect(tokenStore.get()).toBe('mine');
    expect(tokenStore.remembered()).toBe(false);
  });

  it('clears both stores', () => {
    localStorage.setItem(TOKEN_KEY, 'a');
    sessionStorage.setItem(TOKEN_KEY, 'b');
    tokenStore.clear();
    expect(tokenStore.get()).toBeNull();
    expect(tokenStore.remembered()).toBe(false);
  });
});
