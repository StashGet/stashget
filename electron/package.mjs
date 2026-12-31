import { packager } from "@electron/packager";

await packager({
  dir: ".",
  name: "Stashget",
  icon: "electron/Stash.icns",
  appBundleId: "com.stashget.desktop",
  protocols: [{ name: "StashGet links", schemes: ["stashget"] }],
  out: "build",
  overwrite: true,
  prune: false,
  extraResource: ["desktop-bin", ".generated/out", "LICENSE"],
  ignore: /^\/(?!package\.json$|electron(?:\/(?:(?:main|downloads)\.mjs|preload\.cjs))?$)/,
});
