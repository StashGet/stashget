"use client";

import { useStash } from "@/hooks/useStash";
import { FileTransfer } from "@/components/downloads/FileTransfer";
import { isActive } from "@/hooks/useDownloads";
import { StatusFilters } from "@/components/downloads/StatusFilters";
import { CompletedJobs } from "@/components/downloads/CompletedJobs";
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

export default function QueuePage() {
  const router = useRouter();
  const { downloads: transfers, queueRows, data, busy, act, queueBatch, batchProps, bulk, queueFilter, setQueueFilter, queueJobs } = useStash();
  const completed = useMemo(() => data.files.filter(file => file.Downloaded)
    .sort((a, b) => b.Date - a.Date), [data.files]);
  const showCompleted = queueFilter !== "Active" && completed.length > 0;
  const byFilename = useMemo(() => new Map(data.files.map(file => [file.Name, file])), [data.files]);
  return (
    <section aria-label="Queue">
      <StatusFilters value={queueFilter} onChange={filter => {
        if (filter !== queueFilter) queueBatch.setIds(undefined);
        setQueueFilter(filter);
      }} />
      {queueBatch.ids ? (
        <BatchActions
          {...batchProps}
          scope="Queue"
          rows={queueRows}
          batch={queueBatch}
        />
      ) : queueRows.length > 1 ? (
        bulk
      ) : null}
      <div className="list">
        {transfers.filter(isActive).map(row => <FileTransfer key={row.id} row={row} />)}
        {transfers.length === 0 && queueJobs.length === 0 && !showCompleted && (
          <div className="card empty">
            <Icon name="queue" />
            <h2>{queueFilter === "All" ? "Queue is empty" : "No " + queueFilter.toLowerCase() + " downloads"}</h2>
            {queueFilter !== "All" ? (
              <button onClick={() => setQueueFilter("All")}>Show all</button>
            ) : data.files.length > 0 ? (
              <button onClick={() => router.push("/library")}>
                View library
              </button>
            ) : (
              <p>Start a download to track it here.</p>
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
        {showCompleted && <CompletedJobs files={completed} />}
      </div>
    </section>
  );
}
