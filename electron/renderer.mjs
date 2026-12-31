// Static exports cannot contain native Next.js routes. Stage only the renderer
// entry points and resolve shared components directly from the project.
import { copyFile, cp, mkdir, writeFile } from "node:fs/promises";
import tsconfig from "../tsconfig.json" with { type: "json" };

await mkdir(".generated/app", { recursive: true });
for (const file of ["page.tsx", "layout.tsx"]) {
  await copyFile("app/" + file, ".generated/app/" + file);
}
for (const route of ["library", "downloads", "subscriptions", "extensions"]) {
  await cp("app/" + route, ".generated/app/" + route, { recursive: true });
}
await cp("public", ".generated/public", { recursive: true });
await writeFile(".generated/tsconfig.json", JSON.stringify({
  compilerOptions: { ...tsconfig.compilerOptions, paths: { "@/*": ["../*"] } },
  include: ["next-env.d.ts", "app/**/*.tsx", "../types/**/*.ts", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
  exclude: ["node_modules"],
}));
await writeFile(".generated/next.config.mjs", `
export default {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: { root: process.cwd() },
};
`);
