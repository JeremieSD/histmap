// Shows and hides the parts of a page that depend on the day (`timed` in format.js): a page is made on one day and read on another.
import { inTime, isoDay } from './model.js';

export function setClock(root, today = isoDay()) {
  for (const el of root.querySelectorAll('[data-until], [data-after]')) el.hidden = !inTime({ until: el.dataset.until, after: el.dataset.after }, today);
}
