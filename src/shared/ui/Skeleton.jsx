// shared/ui/Skeleton.jsx
export function SkeletonCard() {
  return (
    <div className="card skeleton-card" aria-hidden>
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton" />
    </div>
  );
}
