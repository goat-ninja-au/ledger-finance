// Builds the static single-page version of Ledger.
//   node artifact/build.mjs            -> dist-artifact/ (Claude artifact)
//   node artifact/build.mjs pages      -> dist-pages/    (GitHub Pages)
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";

const target = process.argv[2] === "pages" ? "pages" : "artifact";
const out = target === "pages" ? "dist-pages" : "dist-artifact";
mkdirSync(out, { recursive: true });

await build({
  entryPoints: ["artifact/main.tsx"],
  bundle: true,
  minify: !process.env.DEBUG,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  outfile: `${out}/app.js`,
  tsconfig: "tsconfig.json",
  alias: {
    "next/link": "./artifact/shims/link.tsx",
    "next/navigation": "./artifact/shims/navigation.ts",
    "@supabase/ssr": "./artifact/shims/supabase-ssr.ts",
  },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_BUILD_TARGET": JSON.stringify(target),
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""',
  },
  logLevel: "warning",
  logOverride: { "unsupported-directive": "silent" },
});

execSync(`npx @tailwindcss/cli -i src/app/globals.css -o ${out}/app.css --minify`, { stdio: "inherit" });
copyFileSync("artifact/index.html", `${out}/index.html`);
if (target === "pages") writeFileSync(`${out}/.nojekyll`, "");
console.log("Built", out);
