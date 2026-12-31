
## Units in a table cell
One component, `js/ui/dash/unitchips.js` (`unitChips`): a cell shows the first `UNITS_SHOWN` (2) unit chips, the rest sit behind a small «+N ▾» button that opens a drop-down list (attached to `body`, closes on outside click, Esc, scroll). The cell never wraps, so the row height never changes. Use it in every table that lists units (العملاء، عروض الأسعار); never join unit codes into one string.

## Actions never live in the body
Every action button (add, export, show report, scope select) goes in the title row's tools slot (`frame(..., tip, tools)` / `pageHead(title, tip, ...acts)`), order: search, primary, action menu. Never put one in a row of its own under the filters, and never repeat a count: a filter chip that carries a count «(n)» replaces any separate counter row.
