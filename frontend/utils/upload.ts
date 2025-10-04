import { Platform } from 'react-native';

/**
 * Append a file to FormData in a cross-platform safe way.
 * - Web: fetch(uri) -> Blob -> File, append(field, File)
 * - Native: append(field, { uri, name, type })
 *
 * If uri is a data: URL on web, fetch still works.
 */
export async function appendFormFile(
  form: FormData,
  field: string,
  uri: string,
  options: { name: string; type: string }
): Promise<void> {
  const { name, type } = options;
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    const file = new File([blob], name, { type: blob.type || type });
    form.append(field, file as any);
  } else {
    form.append(field, { uri, name, type } as any);
  }
}
