import { Puzzle } from "lucide-react";
import { PreferenceSwitch } from "./PreferenceSwitch";

type Options = { extensionEnabled: boolean; extensionDirect: boolean };

export function ExtensionSettings({ options, update }: {
  options: Options;
  update: (change: Partial<Options>) => void;
}) {
  return (
    <section aria-label="Browser extension">
      <h3><Puzzle size={17} /> Browser extension</h3>
      <PreferenceSwitch
        label="Accept browser links"
        description="Open links sent through stashget:// on Home. You choose when to download."
        checked={options.extensionEnabled}
        onChange={extensionEnabled => update({ extensionEnabled })}
      />
      <PreferenceSwitch
        label="Prefer direct files"
        description="Skip media detection for incoming links. Leave this off for video pages and playlists."
        checked={options.extensionDirect}
        disabled={!options.extensionEnabled}
        onChange={extensionDirect => update({ extensionDirect })}
      />
    </section>
  );
}
