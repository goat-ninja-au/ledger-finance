// Builds the hosted single-page version of Ledger into dist-artifact/.
//   node artifact/build.mjs
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";

const out = "dist-artifact";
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
    "process.env.NEXT_PUBLIC_ARTIFACT": '"1"',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""',
  },
  logLevel: "warning",
  logOverride: { "unsupported-directive": "silent" },
});

execSync(`npx @tailwindcss/cli -i src/app/globals.css -o ${out}/app.css --minify`, { stdio: "inherit" });
copyFileSync("artifact/index.html", `${out}/index.html`);
console.log("Built", out);
