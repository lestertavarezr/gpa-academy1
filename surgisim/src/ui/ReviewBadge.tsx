/** Every module is pending until stage 4 reads `clinical_reviews`. */
export function ReviewBadge() {
  return (
    <span className="inline-block rounded bg-warn-bg px-2 py-1 text-xs font-medium text-warn-ink">
      Pendiente de revisión clínica
    </span>
  );
}
