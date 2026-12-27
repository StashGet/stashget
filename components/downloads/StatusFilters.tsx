export type StatusFilter = "All" | "Active" | "Finished";

export function StatusFilters({ value, onChange }: {
  value: StatusFilter;
  onChange: (filter: StatusFilter) => void;
}) {
  return (
    <div className="file-filters" role="group" aria-label="Download status">
      {(["All", "Active", "Finished"] as const).map(name => (
        <button key={name} aria-pressed={value === name} onClick={() => onChange(name)}>{name}</button>
      ))}
    </div>
  );
}
