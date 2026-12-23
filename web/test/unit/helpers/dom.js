/** The element of a view (HTML text, src/countries/html.js). `seen: true` takes out what is hidden on that day. */
export function dom(view, { seen = false } = {}) {
  const box = document.createElement('div');
  box.innerHTML = String(view);
  if (seen) for (const el of box.querySelectorAll('[hidden]')) el.remove();
  return box.firstElementChild;
}
