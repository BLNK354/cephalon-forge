/** Shown while a builder loads: the shape of its columns, so the page doesn't jump. */
export function BuilderSkeleton() {
  return (
    <div
      role="status"
      className="arsenal mx-auto max-w-[110rem] px-4 py-5 sm:px-6"
      aria-label="Loading builder"
    >
      <span className="sr-only">Loading builder…</span>
      <div className="flex items-end gap-4" aria-hidden="true">
        <div className="skeleton h-16 w-16" />
        <div className="space-y-2">
          <div className="skeleton h-3 w-28" />
          <div className="skeleton h-8 w-56" />
        </div>
      </div>
      <div
        className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[25rem_minmax(0,1fr)_23rem]"
        aria-hidden="true"
      >
        <div className="hidden space-y-4 lg:block">
          <div className="skeleton h-72" />
          <div className="skeleton h-32" />
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="skeleton h-28" />
            ))}
          </div>
          <div className="skeleton h-80" />
        </div>
        <div className="hidden space-y-4 xl:block">
          <div className="skeleton h-40" />
          <div className="skeleton h-64" />
        </div>
      </div>
    </div>
  );
}
