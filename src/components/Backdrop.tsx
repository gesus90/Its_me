/**
 * Layer behind all content with three soft color blobs. Shape and motion live entirely in the stylesheet so the
 * animation needs no script and stands still under reduced motion.
 */
export function Backdrop() {
  return (
    <div className="bg" aria-hidden="true">
      <span className="glow glow-blue" />
      <span className="glow glow-violet" />
      <span className="glow glow-coral" />
    </div>
  );
}
