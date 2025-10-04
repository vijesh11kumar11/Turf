// @ts-nocheck
import { getImageUrl } from '../utils/media';

// Note: This is a simple unit test stub for getImageUrl's branching.
// Running tests requires a Jest setup which can be added later if not present.

describe('getImageUrl', () => {
  const BASE = 'http://localhost:5000';
  it('returns placeholder for falsy', () => {
    expect(getImageUrl(undefined, BASE)).toContain('placeholder.com');
  });
  it('passes through full http(s) urls', () => {
    expect(getImageUrl('https://cdn.test/img.jpg', BASE)).toBe('https://cdn.test/img.jpg');
  });
  it('prefixes base when starting with /uploads', () => {
    expect(getImageUrl('/uploads/x.jpg', BASE)).toBe(`${BASE}/uploads/x.jpg`);
  });
  it('inserts slash when starting with uploads', () => {
    expect(getImageUrl('uploads/x.jpg', BASE)).toBe(`${BASE}/uploads/x.jpg`);
  });
  it('defaults to /uploads/<path> otherwise', () => {
    expect(getImageUrl('x.jpg', BASE)).toBe(`${BASE}/uploads/x.jpg`);
  });
});
