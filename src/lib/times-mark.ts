// A checked set row reads "60 × 8": the "×" sits midway between the end of
// the load and the start of the reps, however long either number is ("3,75",
// "102,5", "BW", "40 kg"). The fields centre their text, so where the text
// ends depends on its width: this measures it and places the "×".

let canvas: CanvasRenderingContext2D | null | undefined;

/** The width of `text` in `input`'s font, px. */
function textWidth(input: HTMLInputElement, text: string) {
  if (canvas === undefined)
    canvas = document.createElement("canvas").getContext("2d");
  if (!canvas) return 0;
  const style = getComputedStyle(input);
  canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return canvas.measureText(text).width;
}

/** Where an input's text starts and ends on screen, px. */
function inputText(input: HTMLInputElement) {
  const box = input.getBoundingClientRect();
  const style = getComputedStyle(input);
  const left =
    box.left +
    parseFloat(style.borderLeftWidth) +
    parseFloat(style.paddingLeft);
  const right =
    box.right -
    parseFloat(style.borderRightWidth) -
    parseFloat(style.paddingRight);
  const width = Math.min(right - left, textWidth(input, input.value));
  const align = style.textAlign;
  if (align === "right" || align === "end")
    return { left: right - width, right };
  if (align === "left" || align === "start")
    return { left, right: left + width };
  const middle = (left + right) / 2;
  return { left: middle - width / 2, right: middle + width / 2 };
}

/** The right edge of what a load cell shows: its unit marker, its typed value or its text. */
function loadRight(cell: Element) {
  const suffix = cell.querySelector(".set-marker-suffix");
  if (suffix) return suffix.getBoundingClientRect().right;
  const input = cell.querySelector("input");
  if (input) return inputText(input).right;
  // "BW" (with its bodyweight under it) or the no-load "–".
  const shown = cell.querySelector(":scope > [aria-hidden='true']") ?? cell;
  return shown.getBoundingClientRect().right;
}

/**
 * Places the "×" of a checked row midway between its load's last character
 * and its reps' first. Leaves it where the stylesheet put it (the middle of
 * the gap) when the row is not laid out or has no "×".
 */
export function placeTimesMark(row: HTMLElement) {
  const count = row.querySelector<HTMLElement>(".set-count:not(.is-timed)");
  const mark = count?.querySelector<HTMLElement>(":scope > .set-times");
  const reps = count?.querySelector("input");
  const load =
    row.querySelector('[data-pad-field="weight"]')?.closest(".set-field") ??
    row.querySelector(".set-bodyweight, .set-noload");
  if (!count || !mark || !reps || !load) return;
  const box = count.getBoundingClientRect();
  if (!box.width) return;
  const middle = (loadRight(load) + inputText(reps).left) / 2;
  mark.style.setProperty("--times-x", `${(middle - box.left).toFixed(1)}px`);
  mark.classList.add("is-placed");
}
