"use client";

import { useStash } from "@/hooks/useStash";
import { FileTransfer } from "@/components/downloads/FileTransfer";
import { isActive } from "@/hooks/useDownloads";
import { QueueTools } from "@/components/downloads/QueueTools";
import { LibraryCards } from "@/components/library/LibraryCards";
import { BatchActions } from "@/components/downloads/BatchActions";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Thumbnail } from "@/components/library/Thumbnail";
import { CardTitle } from "@/components/library/CardTitle";
import { Icon } from "@/components/ui/Icon";
import { isCancellable, isPausable, isRetryable } from "@/lib/queue";
import { audioFormats } from "@/lib/downloadSettings";
import { toast } from "@/lib/toast-store";
import { duration } from "@/lib/duration";
import { size } from "@/lib/size";

export default function DownloadsPage() {
  const router = useRouter();
  const { files, confirmDelete, query, search, downloads: transfers, queueRows, data, busy, act, queueBatch, batchProps, queueFilter, setQueueFilter, queueJobs } = useStash();
  const showCompleted = queueFilter !== "Active" && files.length > 0;
  const byFilename = useMemo(() => new Map(data.files.map(file => [file.Name, file])), [data.files]);
  return (
    <section aria-label="Downloads">
      <div className="queue-tools">
        {queueBatch.ids ? (
          <BatchActions
            {...batchProps}
            scope="Downloads"
            rows={showCompleted ? [...queueRows, ...files] : queueRows}
            batch={queueBatch}
          />
        ) : (
          <QueueTools selectable={showCompleted || !!queueRows.length} />
        )}
      </div>
      <div className="list">
        {transfers.filter(isActive).map(row => <FileTransfer key={row.id} row={row} />)}
        {transfers.length === 0 && queueJobs.length === 0 && !showCompleted && (
          <div className="card empty">
            <Icon name="download" />
            {query.trim() ? (
              <>
                <h2>No matching downloads</h2>
                <button onClick={() => search("")}>Clear search</button>
              </>
            ) : queueFilter !== "All" ? (
              <>
                <h2>No {queueFilter.toLowerCase()} downloads</h2>
                <button onClick={() => setQueueFilter("All")}>Show all</button>
              </>
            ) : (
              <>
                <h2>No downloads yet</h2>
                <button onClick={() => router.push("/")}>New download</button>
              </>
            )}
          </div>
        )}
        {queueJobs.map((j) => {
          const paused = j.Status === "paused";
          const canPause = isPausable(j);
          const done = isRetryable(j);
          return (
            <article className="card tile job" key={j.ID}>
              {queueBatch.toggle(j.ID, j.Title)}
              <div className="tile-head">
                <Thumbnail
                  job={j}
                  file={byFilename.get(j.File)}
                  audio={audioFormats.includes(j.Mode)}
                />
                <span className="badge capitalize" data-status={j.Status}>
                  {j.Status}
                </span>
              </div>
              <div className="grow">
                <CardTitle id={j.ID} title={j.Title}>
                  {Number(j.Mode)
                    ? j.Mode + "p"
                    : j.Mode.replace(":", " · ").toUpperCase()}
                  {(j.Status === "downloading" || paused) && (
                    <>
                      {" "}
                      {j.Size > 0 &&
                        Math.min(
                          100,
                          Math.round((100 * j.Done) / j.Size),
                        ) + "%"}{" "}
                      {j.Speed > 0 && size(j.Speed) + "/s"}{" "}
                      {j.ETA > 0 && duration(j.ETA) + " left"}
                    </>
                  )}
                </CardTitle>
                {(j.Status === "downloading" ||
                  j.Status === "processing" ||
                  (paused && j.Size > 0)) && (
                  <progress
                    aria-label="Progress"
                    max={j.Size || 1}
                    value={
                      j.Size && j.Status !== "processing"
                        ? j.Done
                        : undefined
                    }
                  />
                )}
                {j.Error && (
                  <small>
                    {j.Error}{" "}
                    <button
                      className="copy-error"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(j.Error);
                          toast.success("Error copied");
                        } catch {
                          toast.error("Clipboard unavailable.");
                        }
                      }}
                    >
                      Copy error
                    </button>
                  </small>
                )}
              </div>
              <div className="actions">
                {(canPause || paused) && (
                  <button
                    className={paused ? "resume" : ""}
                    disabled={busy}
                    onClick={() =>
                      act(paused ? "resume" : "pause", {
                        ID: j.ID,
                      })
                    }
                  >
                    {paused ? "Resume" : "Pause"}
                  </button>
                )}
                {done && (
                  <button
                    disabled={busy}
                    onClick={() => act("retry", { ID: j.ID })}
                  >
                    Retry
                  </button>
                )}
                <button
                  disabled={busy || (!done && !isCancellable(j))}
                  onClick={() =>
                    act(done ? "clear" : "cancel", { ID: j.ID })
                  }
                >
                  {done ? "Clear" : "Cancel"}
                </button>
              </div>
            </article>
          );
        })}
        {transfers.filter(row => !isActive(row)).map(row => <FileTransfer key={row.id} row={row} />)}
        {showCompleted && (
          <LibraryCards files={files} libraryBatch={queueBatch} busy={busy} confirmDelete={confirmDelete} />
        )}
      </div>
    </section>
  );
}
