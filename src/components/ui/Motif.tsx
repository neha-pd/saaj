const PETALS = [-69, 69, -46, 46, -23, 23, 0];

/** The lotus from the crown in SAAJ's logo, between two gold lines. It sits above a section's heading. */
export function Motif({ left = false }: { left?: boolean }) {
  return (
    <span aria-hidden className={`sj-motif ${left ? "sj-left" : ""}`}>
      <svg viewBox="0 0 56 32" width="56" height="32" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
        {PETALS.map((turn) => (
          <path key={turn} d="M28 30C22.500 23 22.500 11 28 3c5.500 8 5.500 20 0 27Z" transform={`rotate(${turn} 28 30)`} className={turn ? undefined : "sj-heart"} />
        ))}
      </svg>
    </span>
  );
}
