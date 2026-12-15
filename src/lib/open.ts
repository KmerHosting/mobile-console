import { openUrl } from "@tauri-apps/plugin-opener";

/** Opens a web address in the user's browser. */
export async function openExternal(url: string) {
  if (!/^(https:|mailto:|tel:)/.test(url)) throw new Error("This link can't be opened.");
  await openUrl(url);
}
