import { FolderOpen } from "lucide-react";
import { toast } from "@/lib/toast-store";

export function RevealButton({ name }: { name: string }) {
  if (!window.stashDesktop) return null;
  return (
    <button
      className="share"
      title="Show in Finder"
      aria-label={"Show in Finder: " + name}
      onClick={async () => {
        const shown = await window.stashDesktop?.reveal(name).catch(() => false);
        if (!shown) toast.error("Could not locate this file.");
      }}
    >
      <FolderOpen size={18} />
    </button>
  );
}
