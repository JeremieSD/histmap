// Info panel content from tile properties (spec 5.6, step 1).
import { articleUrl } from './wiki.js';
import { formatDates } from './years.js';

export function panelModel(props, groups) {
  return {
    qid: props.qid,
    heading: props.label ?? props.title,
    dates: formatDates(props.s, props.e),
    group: groups.find((g) => g.index === props.g)?.name ?? 'Other',
    articleUrl: articleUrl(props.title),
  };
}

/** One-line text for the hover label: name and dates ("Undated" is left out). */
/** The name and dates of a wheel item (dates null for an undated item). */
export function wheelName(props) {
  const dates = formatDates(props.s, props.e);
  return { name: props.label ?? props.title, dates: dates === 'Undated' ? null : dates };
}

export function hoverText(props) {
  const name = props.label ?? props.title;
  const dates = formatDates(props.s, props.e);
  return dates === 'Undated' ? name : `${name} · ${dates}`;
}
