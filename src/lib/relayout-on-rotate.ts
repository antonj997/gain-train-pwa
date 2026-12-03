/**
 * iPhone Safari can keep a set row's height from the middle of a rotation:
 * after landscape and back, the rows stayed two or three times as tall with
 * their content centred in them. Desktop WebKit never does this, so the fix
 * cannot be tested there; it is cheap: once the rotation settles, every set
 * row is taken out of the layout and put back, so WebKit sizes it afresh.
 */
const ROWS = ".set-line";
// iOS reports the new size a little after the rotation, sometimes in steps.
const SETTLE_MS = [0, 250, 700];

export function relayout(root: ParentNode = document): void {
  const all = [...root.querySelectorAll<HTMLElement>(ROWS)];
  // A row with focus keeps it: hidden, its field would lose focus and the
  // pad would close. That row gets its columns nudged instead.
  const focused = all.filter((row) => row.contains(document.activeElement));
  const rows = all.filter((row) => !focused.includes(row));
  for (const row of rows) row.style.display = "none";
  for (const row of focused) row.style.columnGap = "0.5px";
  // Reading a size makes the browser lay out the page without the rows.
  void document.body.offsetHeight;
  for (const row of rows) row.style.display = "";
  for (const row of focused) row.style.columnGap = "";
}

export function relayoutOnRotate(target: Window = window): () => void {
  const timers: number[] = [];
  const query = target.matchMedia?.("(orientation: portrait)");
  const rotated = () => {
    for (const timer of timers.splice(0)) target.clearTimeout(timer);
    for (const ms of SETTLE_MS)
      timers.push(
        target.setTimeout(
          () => target.requestAnimationFrame(() => relayout(target.document)),
          ms,
        ),
      );
  };
  query?.addEventListener?.("change", rotated);
  target.addEventListener("orientationchange", rotated);
  return () => {
    for (const timer of timers.splice(0)) target.clearTimeout(timer);
    query?.removeEventListener?.("change", rotated);
    target.removeEventListener("orientationchange", rotated);
  };
}
