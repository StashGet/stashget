import { useStash } from "@/hooks/useStash";
import { StatusFilters } from "./StatusFilters";

export function QueueTools({ selectable }: { selectable: boolean }) {
  const { bulk, queueRows, queueFilter, setQueueFilter, queueBatch, counts } = useStash();

  return (
    <>
      <StatusFilters value={queueFilter} counts={counts} onChange={filter => {
        if (filter !== queueFilter) queueBatch.setIds(undefined);
        setQueueFilter(filter);
      }} />
      {selectable && (
        <button className="select-downloads" onClick={() => queueBatch.setIds(new Set())}>
          Select
        </button>
      )}
      {queueRows.length > 1 && bulk}
    </>
  );
}
