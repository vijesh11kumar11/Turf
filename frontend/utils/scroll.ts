import { Platform } from 'react-native';

/**
 * Scroll the page to bring an element with the given id into view (web only).
 * No-op on native platforms.
 */
export function scrollIntoViewWeb(elementId: string, options?: ScrollIntoViewOptions) {
  if (Platform.OS !== 'web') return;
  try {
    const el = (globalThis as any)?.document?.getElementById?.(elementId);
    el?.scrollIntoView?.(options || { behavior: 'smooth', block: 'center' });
  } catch {
    // ignore
  }
}

/**
 * Scroll to top of the page (web only). No-op on native.
 */
export function scrollToTopWeb() {
  if (Platform.OS !== 'web') return;
  try {
    (globalThis as any)?.window?.scrollTo?.(0, 0);
  } catch {
    // ignore
  }
}
