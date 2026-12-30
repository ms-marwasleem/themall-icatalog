import { h } from '../dom.js';
/** The one dashboard page layout: title and filters / intro / tabs sit OUTSIDE, everything else (cards, charts, tables) sits INSIDE one rectangle. Returns the children of the page root. */
export const frame = (title, head, body) => [title ? h('h4.sech', {}, title) : null, ...head.flat(), h('div.card2.dbox', {}, ...body.flat())].filter(Boolean);
