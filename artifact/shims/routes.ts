// Hash routing for the hosted build. "#settings" is reserved by claude.ai, so
// the Settings page lives at "#preferences".
export const PATH_TO_HASH: Record<string, string> = { "/settings": "preferences" };
export const HASH_TO_PATH: Record<string, string> = { preferences: "/settings" };

export function toHash(href: string) {
  const path = href.split("#")[0].split("?")[0] || "/overview";
  const name = PATH_TO_HASH[path] ?? (path.replace(/^\//, "") || "overview");
  return `#${name}`;
}

export function currentPath() {
  const h = typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "");
  if (!h) return "/overview";
  return HASH_TO_PATH[h] ?? `/${h}`;
}
