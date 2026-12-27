import { packager } from "@electron/packager";

await packager({
  dir: ".",
  name: "Stashget",
  out: "build",
  overwrite: true,
  prune: false,
  ignore: /^\/(?!package\.json$|electron(?:\/main\.mjs)?$|out(?:\/|$))/,
});
