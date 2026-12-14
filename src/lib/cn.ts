/** Tiny className joiner (avoids an extra dependency). */
export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}
