interface AnalysisStatusProps {
  busy: boolean;
  /** What finished, once results are on screen. */
  done: string | null;
}

/**
 * Always-mounted polite live region, so screen reader users hear when an
 * analysis starts and finishes. Errors are announced by their own
 * role="alert" and are not repeated here.
 */
export default function AnalysisStatus({ busy, done }: AnalysisStatusProps) {
  return (
    <p role="status" aria-atomic="true" className="sr-only">
      {busy ? "Analyzing. This can take up to a minute." : (done ?? "")}
    </p>
  );
}
