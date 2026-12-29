import { describe, expect, it } from 'vitest';
import { authHref, movedAuthHref, safeNextPath, viewForPath } from './auth-views';

describe('account page addresses', () => {
  it('keeps the four addresses that emails and bookmarks rely on', () => {
    expect(viewForPath('/login')).toBe('sign-in');
    expect(viewForPath('/register')).toBe('create-account');
    expect(viewForPath('/forgot-password')).toBe('forgot-password');
    expect(viewForPath('/reset-password')).toBe('reset-password');
    expect(viewForPath('/terms')).toBeNull();
  });

  it('carries what the page reads', () => {
    expect(authHref('create-account', { pathname: '/', search: '' }, { plan: 'business' })).toBe(
      '/register?plan=business',
    );
  });

  it('comes back to the page the link was on', () => {
    expect(authHref('sign-in', { pathname: '/q/abc', search: '?from=gate' })).toBe(
      '/login?next=%2Fq%2Fabc%3Ffrom%3Dgate',
    );
  });

  it('keeps the way back while moving between account pages', () => {
    const login = { pathname: '/login', search: '?next=%2Ftrips' };
    expect(authHref('forgot-password', login)).toBe('/forgot-password?next=%2Ftrips');
    expect(authHref('create-account', { pathname: '/login', search: '' })).toBe('/register');
  });

  it('drops the reset token once the password is set', () => {
    const reset = { pathname: '/reset-password', search: '?token=abc' };
    expect(authHref('sign-in', reset)).toBe('/login');
  });

  it('never carries a way back to another site', () => {
    const login = { pathname: '/login', search: '?next=https%3A%2F%2Fevil.example' };
    expect(authHref('create-account', login)).toBe('/register');
  });

  it('moves an older ?auth= address to the page, keeping both sides of it', () => {
    expect(movedAuthHref({ pathname: '/terms', search: '?section=4&auth=sign-in' })).toBe(
      '/login?next=%2Fterms%3Fsection%3D4',
    );
    expect(movedAuthHref({ pathname: '/r/ABC', search: '?auth=create-account&ref=ABC' })).toBe(
      '/register?ref=ABC&next=%2Fr%2FABC',
    );
    expect(movedAuthHref({ pathname: '/', search: '?auth=create-account' })).toBe('/register');
    expect(movedAuthHref({ pathname: '/terms', search: '?auth=somewhere' })).toBeNull();
    expect(movedAuthHref({ pathname: '/terms', search: '' })).toBeNull();
  });

  it('honours ?next= only for a path on this site', () => {
    expect(safeNextPath('/trips/42')).toBe('/trips/42');
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('/\\evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});
