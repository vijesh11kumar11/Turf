import { Platform } from 'react-native';
import { API_BASE_URL } from '../config/env';

/**
 * Build a safe absolute media URL.
 * - Prefixes relative paths with API_BASE_URL
 * - On iOS production, upgrades http->https to satisfy ATS when possible
 */
export function resolveMediaUrl(pathOrUrl?: string | null): string | undefined {
  if (!pathOrUrl) return undefined;
  let url = pathOrUrl.trim();
  if (!url) return undefined;

  const isAbsolute = /^https?:\/\//i.test(url);
  if (!isAbsolute) {
    const base = API_BASE_URL.replace(/\/$/, '');
    const rel = url.startsWith('/') ? url : `/${url}`;
    url = `${base}${rel}`;
  }

  // Enforce HTTPS on iOS in production to avoid ATS blocks
  const isProduction = !__DEV__ && String(process.env.EXPO_PUBLIC_NODE_ENV || process.env.NODE_ENV || 'production').toLowerCase() === 'production';
  if (Platform.OS === 'ios' && isProduction && url.startsWith('http://')) {
    url = url.replace(/^http:\/\//i, 'https://');
  }

  return url;
}

/**
 * Legacy/test-facing helper: builds a full image URL using an optional base.
 * Mirrors older getImageUrl behavior expected by tests.
 */
export function getImageUrl(pathOrUrl?: string | null, base?: string): string {
  const placeholder = 'https://via.placeholder.com/200x200?text=No+Image';
  if (!pathOrUrl) return placeholder;
  let input = String(pathOrUrl).trim();
  if (!input) return placeholder;

  // Pass through absolute URLs
  if (/^https?:\/\//i.test(input)) return input;

  const baseUrl = (base || API_BASE_URL || '').replace(/\/$/, '');
  if (input.startsWith('/uploads')) return `${baseUrl}${input}`;
  if (input.startsWith('uploads')) return `${baseUrl}/${input}`;
  // Default to /uploads/<path>
  return `${baseUrl}/uploads/${input.replace(/^\/+/, '')}`;
}

export default resolveMediaUrl;
 
