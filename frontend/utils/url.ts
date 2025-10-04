/**
 * Safely join a base URL and a path, avoiding duplicate slashes.
 * Example: joinUrl('https://api.example.com/', '/user/profile') => 'https://api.example.com/user/profile'
 */
export function joinUrl(base: string, path: string): string {
  const b = (base || '').replace(/\/$/, '');
  const p = (path || '').replace(/^\//, '');
  if (!b) return `/${p}`;
  if (!p) return b;
  return `${b}/${p}`;
}

export default joinUrl;
