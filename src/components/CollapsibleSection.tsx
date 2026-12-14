/** Header status for a section with nothing picked; shown muted */
export const NOT_USED = 'Not used';

/** A profile panel section: a header with its current value, expanding to its options. */
export function CollapsibleSection({
  title,
  status,
  isOpen,
  onToggle,
  children,
}: {
  title: React.ReactNode;
  /** short summary shown in the header, e.g. "Soft Autumn" or "Not used" */
  status: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`collapsible-section ${isOpen ? 'open' : ''}`}>
      <button type="button" className="section-toggle" aria-expanded={isOpen} onClick={onToggle}>
        <span className="section-title">
          <span className="chevron" aria-hidden="true" />
          {title}
        </span>
        <span className={`section-status ${status === NOT_USED ? 'off' : ''}`}>{status}</span>
      </button>
      {isOpen && <div className="section-content">{children}</div>}
    </section>
  );
}
