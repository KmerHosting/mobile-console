// Small pure helpers with no React Native imports, so tests can run them under plain Node.

/** Fills `{name}` placeholders from vars; unknown placeholders stay as they are. */
export function fillTemplate(template: string, vars?: Record<string, string | number>) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

/** The PKCE code or the error carried by an OAuth redirect, from its query or fragment. */
export function parseAuthRedirect(url: string) {
  const query = url.includes("?") ? url.slice(url.indexOf("?") + 1).split("#")[0] : "";
  const fragment = url.includes("#") ? url.slice(url.indexOf("#") + 1) : "";
  const params = new URLSearchParams(query);
  const hash = new URLSearchParams(fragment);
  const get = (key: string) => params.get(key) ?? hash.get(key);
  return { code: get("code"), error: get("error_description") || get("error") };
}

/** The one-time SSO ticket in the VPS portal's authorize URL. */
export function ticketFromAuthorizeUrl(url: string) {
  try {
    return new URL(url).searchParams.get("kh_sso");
  } catch {
    return null;
  }
}
