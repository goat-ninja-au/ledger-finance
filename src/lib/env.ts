/**
 * Build target:
 *  - "next"     the full Next.js app (default)
 *  - "artifact" the static bundle hosted as a Claude artifact (artifact/build.mjs artifact)
 *  - "pages"    the static bundle for GitHub Pages (artifact/build.mjs pages)
 */
export const BUILD_TARGET = process.env.NEXT_PUBLIC_BUILD_TARGET || "next";
export const IS_ARTIFACT = BUILD_TARGET === "artifact";
export const IS_PAGES = BUILD_TARGET === "pages";
