import { packager } from "@electron/packager";

await packager({
  dir: ".",
  name: "Stashget",
  ...(process.platform === "darwin" ? { icon: "electron/Stash.icns" } : {}),
  ...(process.env.MAC_SIGN_IDENTITY ? { osxSign: {
    identity: process.env.MAC_SIGN_IDENTITY,
    optionsForFile: () => ({ hardenedRuntime: true }),
  } } : {}),
  appBundleId: "com.stashget.desktop",
  protocols: [{ name: "StashGet links", schemes: ["stashget"] }],
  out: "build",
  overwrite: true,
  prune: false,
  extraResource: ["desktop-bin", ".generated/out", "LICENSE"],
  ignore: /^\/(?!package\.json$|electron(?:\/(?:(?:main|downloads)\.mjs|preload\.cjs))?$)/,
});
