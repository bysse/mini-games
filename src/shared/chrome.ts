/** Page chrome shared by all games: back button, page title. */
import { common } from "./i18n";
import { backHref } from "./nav";

/** Add a "back" button in the top-left corner: to the calling game if opened from one, else the overview. */
export function addBackButton(href = backHref()): HTMLAnchorElement {
  const a = document.createElement("a");
  a.className = "mg-back";
  a.href = href;
  a.setAttribute("aria-label", common.back);
  a.textContent = "<";
  document.body.appendChild(a);
  return a;
}
