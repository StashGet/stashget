import { File, FolderOpen, Pause, Play, RotateCw, X } from "lucide-react";
import { useStash } from "@/hooks/useStash";
import { isActive } from "@/hooks/useDownloads";
import { duration } from "@/lib/duration";
import { size } from "@/lib/size";
import { toast } from "@/lib/toast-store";
import type { DownloadAction, DownloadRow } from "@/types/desktop";

async function run(action: DownloadAction, id?: string) {
  try {
    const error = await window.stashDesktop?.downloadAction(action, id);
    if (error) toast.error(error);
  } catch {
    toast.error("Couldn’t perform that download action.");
  }
}

export function FileTransfer({ row }: { row: DownloadRow }) {
  const { queueBatch } = useStash();
  const active = isActive(row);
  const percent = row.total ? Math.floor(100 * row.received / row.total) : null;
  const seconds = row.status === "downloading" && row.speed > 0 && row.total > row.received
    ? Math.ceil((row.total - row.received) / row.speed) : 0;
  function button(action: DownloadAction, label: string, Icon: typeof Pause) {
    return <button title={label} aria-label={label} onClick={() => run(action, row.id)}>
      <Icon size={17} />
    </button>;
  }
  return (
    <article className="card tile job">
      {row.status !== "completed" && queueBatch.toggle(row.id, row.name)}
      <div className="tile-head">
        <div className="thumbnail"><File size={40} aria-hidden /></div>
        <span className="badge capitalize" data-status={row.status}>{row.status}</span>
      </div>
      <div className="grow">
        <strong className="block truncate" title={row.name}>{row.name}</strong>
        <small className="metadata">
          {row.source} · {size(row.received)}
          {active && percent !== null && " of " + size(row.total) + " (" + percent + "%)"}
          {row.status === "downloading" && row.speed > 0 && " · " + size(row.speed) + "/s"}
          {seconds > 0 && " · " + duration(seconds) + " left"}
        </small>
        {active && <progress aria-label={row.name} max={100} value={percent ?? undefined} />}
      </div>
      <div className="actions">
      {(row.status === "waiting" || row.status === "downloading") && button("pause", "Pause", Pause)}
      {(row.status === "paused" || row.status === "interrupted") && button("resume", "Resume", Play)}
      {row.retryable && button("retry", "Retry", RotateCw)}
      {row.status === "completed" && button("reveal", window.stashDesktop?.mac ? "Show in Finder" : "Show in folder", FolderOpen)}
      {active ? button("cancel", "Cancel", X) : button("forget", "Remove from history", X)}
      </div>
    </article>
  );
}
