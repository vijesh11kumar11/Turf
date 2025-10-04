import { Alert, Platform } from 'react-native';

export type ConfirmOptions = {
  okLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

// Small cross-platform confirm that returns a Promise<boolean>
export async function confirmAsync(title: string, message?: string, opts: ConfirmOptions = {}): Promise<boolean> {
  const { okLabel = 'OK', cancelLabel = 'Cancel' } = opts;
  if (Platform.OS === 'web') {
    try {
      const w: any = (globalThis as any).window;
      if (w?.confirm) return !!w.confirm(message ? `${title}\n\n${message}` : title);
    } catch {}
    // Fallback to true if confirm not available? safer to default false
    return false;
  }
  return new Promise((resolve) => {
    Alert.alert(title, message || '', [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

export default confirmAsync;
