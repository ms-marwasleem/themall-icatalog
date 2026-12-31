
## Units in a table cell
One component, `js/ui/dash/unitchips.js` (`unitChips`): a cell shows the first `UNITS_SHOWN` (2) unit chips, the rest sit behind a small «+N ▾» button that opens a drop-down list (attached to `body`, closes on outside click, Esc, scroll). The cell never wraps, so the row height never changes. Use it in every table that lists units (العملاء، عروض الأسعار); never join unit codes into one string.
