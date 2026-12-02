/**
 * Ebene hinter allem Inhalt mit drei weichen Farbflächen. Form und Bewegung stehen vollständig im Stylesheet,
 * damit die Animation ohne Skript auskommt und bei reduzierter Bewegung still steht.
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
