export type StatusFilter = "All" | "Active" | "Finished";

export function StatusFilters({ value, counts, onChange }: {
  value: StatusFilter;
  counts: Record<StatusFilter, number>;
  onChange: (filter: StatusFilter) => void;
}) {
  return (
    <div className="file-filters" role="group" aria-label="Download status">
      {(["All", "Active", "Finished"] as const).map(name => (
        <button key={name} aria-pressed={value === name} onClick={() => onChange(name)}>{name} <span>{counts[name]}</span></button>
      ))}
    </div>
  );
}
