export function ListSkeleton({
  label = "Loading…",
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="skeleton-list" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton-row" aria-hidden>
          <i />
          <span>
            <b />
            <b />
          </span>
        </div>
      ))}
    </div>
  );
}
export function DeskSkeleton({
  label = "Opening your notebook…",
}: {
  label?: string;
}) {
  return (
    <div className="desk skeleton-desk">
      <div className="desk-bar" aria-hidden>
        <i className="skeleton-heading" />
      </div>
      <div className="desk-grid">
        <aside className="rail desktop-rail" aria-hidden>
          <span />
          <span />
          <span />
        </aside>
        <div className="desk-main">
          <div className="skeleton-heading" aria-hidden />
          <ListSkeleton label={label} rows={4} />
        </div>
      </div>
    </div>
  );
}
