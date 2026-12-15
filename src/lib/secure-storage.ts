import * as SecureStore from "expo-secure-store";

// SecureStore values are limited to about 2 KB on some platforms, and a Supabase session
// (access and refresh tokens, user) is larger. Values are split into chunks under one key.
const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

function safeKey(key: string) {
  return key.replace(/[^A-Za-z0-9._-]/g, "_");
}

export async function getItem(key: string): Promise<string | null> {
  const base = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${base}.n`, options));
  if (!Number.isInteger(count) || count <= 0) return null;
  const parts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const part = await SecureStore.getItemAsync(`${base}.${index}`, options);
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join("");
}

export async function setItem(key: string, value: string): Promise<void> {
  const base = safeKey(key);
  const previous = Number(await SecureStore.getItemAsync(`${base}.n`, options)) || 0;
  const count = Math.max(1, Math.ceil(value.length / CHUNK));
  for (let index = 0; index < count; index += 1) {
    await SecureStore.setItemAsync(`${base}.${index}`, value.slice(index * CHUNK, (index + 1) * CHUNK), options);
  }
  await SecureStore.setItemAsync(`${base}.n`, String(count), options);
  for (let index = count; index < previous; index += 1) {
    await SecureStore.deleteItemAsync(`${base}.${index}`, options);
  }
}

export async function removeItem(key: string): Promise<void> {
  const base = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${base}.n`, options)) || 0;
  for (let index = 0; index < count; index += 1) {
    await SecureStore.deleteItemAsync(`${base}.${index}`, options);
  }
  await SecureStore.deleteItemAsync(`${base}.n`, options);
}

export const secureStorage = { getItem, setItem, removeItem };
