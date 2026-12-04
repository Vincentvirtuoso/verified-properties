export function Pending({ children }: { children?: React.ReactNode }) {
  return (
    <span className="rounded bg-warning/15 px-1.5 py-0.5 text-sm text-warning">
      [Pending: {children ?? "approved wording"}]
    </span>
  );
}
