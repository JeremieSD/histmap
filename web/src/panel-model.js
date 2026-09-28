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
