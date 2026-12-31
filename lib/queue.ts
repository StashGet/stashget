export type QueueRow = { ID: string; Title: string; Status?: string; desktop?: boolean; retryable?: boolean };

export function isPausable({ Status }: QueueRow) {
  return Status === "waiting" || Status === "queued" || Status === "downloading";
}

export function canRetry(row: QueueRow) {
  return isRetryable(row) && row.retryable !== false;
}

export function isRetryable({ Status }: QueueRow) {
  return Status === "failed" || Status === "cancelled";
}

export function isCancellable(row: QueueRow) {
  return row.Status === "connecting" || row.Status === "interrupted" || isPausable(row) || row.Status === "paused" ||
    row.Status === "processing" || row.Status === "pausing";
}

export function availableIndices(preview?: { Items?: { Unavailable: boolean }[] } | null) {
  const indices: number[] = [];
  preview?.Items?.forEach((item, index) => {
    if (!item.Unavailable) indices.push(index);
  });
  return indices;
}
