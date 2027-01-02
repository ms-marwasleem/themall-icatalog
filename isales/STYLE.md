# iSALES style system

One set of tokens and components for the tool **and** the dashboard. Source of truth: `css/tokens.css` (colours per theme) and `css/system.css` (sizes, roles, components; loaded last).

## Code layout (2026-12-31 rebuild: one design system, one module per part)
CSS load order (index.html): `fonts` → `tokens` → `base` → `ui/*` (tool components) → `pdf` → `dash/*` (dashboard components) → `system`.
| File | Owns |
|---|---|
| `tokens.css` | EVERY value: colours per theme, role sizes `--fs-s/b/h`, fluid ladder `--fz-N` (N/10 rem), fixed ladder `--fp-N` (N px), static palette (paper/ink/doc-line, feedback, navy, viz-*), radii, easing |
| `base.css` | reset, root scale, utilities (`[hidden]`, reduced motion) |
| `ui/layout.css` `nav.css` `plan.css` `panel.css` `home.css` `gallery.css` `location.css` `calc.css` `customplan.css` `shortlist.css` `sheet.css` `dialog.css` `account.css` `controls.css` | one component each (selectors start with the component's class) |
| `dash/tabs.css` `table.css` `forms.css` `account.css` `stats.css` `charts.css` `reports.css` `clients.css` `project.css` `core.css` | the dashboard, one component each |
| `pdf.css` `share.css` | client PDF and client web page (same tokens, fixed px ladder) |
| `system.css` | cross-cutting rules that are not tied to one component (profiles, alignment, one-frame rules) |

Rules enforced by `node scripts/check-tokens.mjs` (also part of `npm test`):
1. No literal font-size, hex/rgb colour or colour keyword in any CSS file except `tokens.css`; no undefined token. Components say `var(--fs-b)`, `var(--fz-26)`, `var(--ok)`, `var(--doc-line)`.
2. No colour literal in JS. Colours come from `js/ui/palette.js`: `col('--viz-gold')` (resolved value, for SVG attributes / canvas / html2canvas) or `v('viz-gold')` (`var(--viz-gold)` for inline custom properties).
3. `!important` only in `base.css` utilities and the phone "expanded panel" state in `ui/layout.css`.
4. To change a look, edit the ONE component file (or one token); never add an override in another file.

## Profiles (each has its own sizes; changing one must not break the others)
| Profile | Condition | Where it is used |
|---|---|---|
| Phone portrait | `orientation:portrait` and width < 600px | sales reps outside the office |
| Tablet / iPad | width ≥ 600px portrait, and landscape tablets | visits and the office |
| Desktop / wall screens | landscape | office |

Always test all four viewports before publishing (390×844, 820×1180, 1180×820, 1600×900).

## Type scale: three sizes only
| Token | Role | Phone portrait | Other profiles |
|---|---|---|---|
| `--fs-h` | Heading (= the floor title "الدور الأرضي"), dashboard headings, nearby-places title | 1.5rem (min 14px) | 1.9rem |
| `--fs-b` | Body: list rows (دورات مياه، مصلى)، numbers in paragraphs, table cells, nearby-place rows | 1.3rem (min 12px) | 1.5rem |
| `--fs-s` | Note: explanatory line ("12 وحدة · مساحات من…")، filter chips, pills, hints, table headers | 1.2rem (min 11px) | 1.3rem |

The dashboard tokens `--d-t/h/b/s` are aliases of these. Never write a literal font size in a component; use a token. The only exceptions are the top dashboard tabs on phones and display numbers (KPI, price, hero).

## Components
- **Pill / chip / status badge** (`.pill`, `.fb`, `.status-badge`): fixed height `--pill-h` and font `--fs-s`. They never scale with the neighbouring text.
- **Button** (`.btn`): height `--btn-h`, font `--fs-b`.
- **Card / panel**: radius `--r-panel` (panels) or `--card-r` (cards), padding `--card-pad`.
- **Colours**: one palette per theme (dark / light). `--accent` (= `--gold`) is the only accent, in both themes. Semantic colours only for status: available `--st-available`, reserved `--st-reserved`, sold `--st-sold`. Buttons such as logout are neutral (no orange/red).

## Alignment (mandatory, every page of the dashboard, the tool and the client page)
- **Information goes to the START (right in Arabic):** titles, sentences, dropdowns, filters, search, chips, labels.
- **Actions go to the END (left in Arabic):** «+ إضافة…», «+ مهمة جديدة», تصدير، استيراد، حذف، اجعلها افتراضية. They sit on the same row as the information when there is room.
- One component does it: put the row in `.dbar` (or `.dt-bar`) and give the actions the classes `.btn` or wrap several in `.acts`; `system.css` §9 places them. Never position an action with ad-hoc margins or `flex-end`.
- Page frame: title and filters / intro / tabs OUTSIDE the rectangle, all information (cards, charts, tables) INSIDE one `.card2.dbox` (`frame()` in `dash/layout.js`).
- Check: `node scripts/check-align.mjs` walks every dashboard tab at phone, tablet and desktop sizes and reports any action button that is not at the END of its row.

## Page titles, title-row tools, menus, switches (2026-12-31)
- **Every dashboard page has a title** from the shared component (`frame()` or `pageHead()` in `dash/layout.js`), with the «i» always right next to it, never alone.
- A page with ONE section has ONE page title. A page made of several sections stacked under each other (project details, custom plan) has NO page title: it starts straight with the section titles (each `tipHead('h4', …)`), and the page explanation goes into the first section's «i».
- **Title row** = title + «i» at the START; search field, primary action («+ إضافة …») and the action menu at the END, in one group (`frame(…, tools)` / `pageHead(title, tip, …tools)`). Text fields use `.numin.dsearch` (height `--ctl-h`, text `--fs-b`, width `--ctl-w`).
- **Several secondary actions** (export, import, templates, sources, fields) go into ONE drop-down: `actionMenu(label, items)` in `dash/actionmenu.js` (css `ui/actionmenu.css`). Items the user has no permission for are simply not passed. The primary action stays a button beside it.
- **On/off** settings use `toggle(on, onSet, label)` (`dash/toggle.js`, css `ui/toggle.css`), placed in the title row; never an «enabled / disabled» drop-down.
- **Unit locations** have one data source (`db.project.locations`), one management window (`manageLocationsDlg`, opened by the small button above the units table and the price-per-m² table) and one tab «مواقع الوحدات» (same component inline). Any change redraws every open view.

## Rules
1. Add new sizes/colours as tokens first, then use them.
2. Scroll only where the content needs it: vertical panels use `overflow-x:hidden; touch-action:pan-y`; tables scroll in both directions.
3. Sticky table headers must have an opaque background and a z-index above the rows.
4. UI wording: formal Arabic (فصحى), addressed to a male user.

## Dashboard structure (2026-12-30)
- Four sections with inner tabs (max 5 each): إحصائيات (أداء المبيعات، الوحدات، عروض الأسعار، العملاء)، CRM (العملاء، المهام، عروض الأسعار، طلبات iCATALOG، إحصائيات التحويل)، المشروع (الوحدات، مراحل الطرح، الخطط وأسعار المتر، مواقع الوحدات، المشروع)، الفريق والإدارة (الموظفون، التقارير، الإعدادات). Groups live in `js/ui/dash/index.js` (`GROUPS`); a section or tab the user has no permission for is hidden.
- Table cells are never open boxes: a pen opens the editor with ✓ / ✗ (`penCell` in `dash/table.js`, `penField` in `dash/phonecell.js`). Sensitive changes ask «من X إلى Y» first; after saving a toast «تم الحفظ» with «تراجع» appears.
- Message templates: defaults by the admin (Settings tab), personal copy per user (`user.tpl`, edited in «حسابي»); logic in `js/core/templates.js`.

## Explanations and shortcuts (2026-12-30)
- **infoTip** (`dash/layout.js` `tipHead` / `tipBox`, css system.css §10): every explanatory sentence of a dashboard page sits behind a small «i» next to its heading; the text slides open under it and closes on a second tap or a tap outside. Never use it for empty states or important warnings.
- **goLink / emptyState** (`layout.js`, css §11): when a list/statistic is empty (or a note says "set it in another tab") because the data is edited on another page, show the explanation plus a shortcut button at the END of the row. It uses the same navigation as global search (`dashnav.js` `setNav`) and only appears if the user may open that page.
- Tabs that show a total above them have no «الكل» tab (units statistics).
- Scrolling: only `.adm-body` scrolls vertically (the `.tpanel` fills the remaining height); grids use `minmax(min(Nrem,100%),1fr)` so cards never spill past the panel.

## One-place rules (2026-12-31) — all in css/system.css, never per page
- **Page frame**: the tab panel is the ONLY frame. `.dbox` (the extra box inside a page) has no border/background/padding; same single-frame layout on phone, tablet and desktop (`.tpanel` has no border of its own on phone).
- **Period filter**: no «الفترة الزمنية» label; the chips and the employee dropdown explain themselves.
- **Chart titles** (cards in `.sgrid`, `.perf-c`, `.ch-card`): `--d-b`, weight 400.
- **KPI cards**: tokens `--kl-fs` (label, a notch under a note) and `--ku-fs` (unit next to a number: يوم، جنيه مصري، مليون). A value may be `[number, unit]`; the unit renders small on the same line (`kpiCard` in statsboard.js, links.js).
- **Account buttons** («حسابي» / «تسجيل خروج»): tab height (`3.4rem`), `--d-s`, weight 400.
- **Sales chart** («المبيعات خلال الفترة»): step follows the chosen period (days ≤31 d, weeks ≤120 d, months beyond).

## No duplicates (2026-12-31)
- One home per piece of data. Unit location NAMES: managed from the Units table («إدارة أسماء المواقع», admin); which unit sits where: the location column of the Units table. Quote/client statistics (cards, charts, per-employee table): Statistics section only; CRM «عروض الأسعار» is the table of sent quotes, CRM has no statistics page. Do not add a page that re-edits or re-counts something another page already owns; use a shortcut (`goLink`) instead.

## Pricing section (2026-12-31)
- Own section «التسعير» with four inner tabs: خطط السداد (`plansPage`), دفعة الصيانة (`maintPage`, admin), أسعار المتر (`ppmPage`), الخطة المخصصة (`customPage`, heading «إعدادات الخطة المخصصة»). A tab's own title is the heading; no extra wrapper frame around a table.
- Custom plan: the years-effect shows ONE example for the year count picked in its small selector.

## Tabs carry no frame
Main tabs, inner tabs and sub-tabs are only tabs (active = tint + gold line on the tab). Nothing frames the content under a tab and no line runs under a tab row; content uses the full page width. Only parts (cards, tables, titled sections) have frames. Rule lives once at the end of `css/system.css`.

## Sizes follow the device, not the way it is held

Text (`--fs-s/b/h`), controls (`--ctl-h`, `--pill-h`, `--btn-h`) and the `--fz-N` ladder are built from one device unit `--du` (tokens.css):

| Device | `--du` | Text profile |
|---|---|---|
| Desktop / wall screen (mouse) | `1rem` (unchanged) | base |
| Touch phone (short side < 600px) | short side / 40 | small (phone) |
| Touch tablet (short side >= 600px) | short side / 82 | base |

A phone therefore keeps the same font, button, chip and field sizes in portrait and in landscape, and so does a tablet.
Only the arrangement of elements may change with the orientation (layout rules keep using `orientation`); never size a font or a control per orientation.

## Back / close returns to the same point

Anything the user opens from the dashboard or the tool and can leave again (a quote preview, a client timeline, a dialog) opens as a pop-up over the page, with the shared ✕ (`.dlg-x`) and tap-outside to close, so closing leaves the page exactly as it was (tab, scroll, filters, open card). Never open such a view with a link to a new page: in the installed app its back button lands on the start screen. The quote preview uses `dash/quoteview.js` (iframe of `/s/<id>?view=1&embed=1`; the public client page itself is unchanged).

## Chips versus tabs

Tabs (underlined, `.adm-tabs / .inner-tabs / .ctabs`) are for sections of a page. A choice that only filters the same content (floors, launch phases, modes) is a chip bar: `div.chips.chipbar` with `button.pill.sm(.on)`: one row, scrolls sideways when long, starts at the reading edge (controls.css).

## Money in the dashboard

Cards show the number big and the scale + currency small (`moneyParts` in dash/salescharts.js). The currency word is short and without the country («جنيه», «ريال», «درهم»), from one place (`curWord`).

## Alert badges sit on the exact place (2026-12-31)
- One source: `js/ui/dash/alerts.js` (`alertCounts(user)`). Every red number on the dashboard (section badge, inner-tab badge, and the badge inside the page) reads it. Never count in a page or in index.js.
- Rule: every alert has (1) a key in `alertCounts`, (2) its tab(s) in `TAB_ALERTS`, and (3) an `alertDot(key, user)` placed on the element the alert is about: the overdue-follow-ups pill, the transferred-clients card, the overdue / today task headings, the "new" chip of catalog requests, the pending-approvals heading, the missing-price warning line, the incomplete-units warning line. A tab badge = sum of its alerts; a section badge = sum of its tabs. Hovering a tab badge lists what it is made of (`tabTitle`).
- A new alert type is not finished until it has all three. The dot disappears by itself when the alert is solved (it is drawn from the count, no stored state).
- One look: `b.dot` in css/dash/core.css (red `--bad-2`); only its margin differs per place.

## Title row, explanation, landscape (2026-12-31)
- Title row (`.ihead` with `.ttools`): on a wide row everything stays on one line (tools never wrap, the search shrinks). When the row is narrow (container query `ihead`, 620px) the search stays on the title line, the explanation opens directly under that line, and the buttons come after it at the END. An explanation sits right under the title it explains, never after buttons, filters or tables.
- Landscape: bottom nav buttons share the free width (`minmax(0,1fr)`, ellipsis on the label), never overlap the icon; home tiles grow with their label instead of cutting it; account side rows wrap by word, not by letter; the global search never gets narrower than 210px.
- Stage-board client card: name at START, temperature (dot + word, no frame) at END; phone at START, date at END of the next line; actions at END. No red frame for overdue or hot clients: an alert is a badge (see alerts), not a border.
- A heading with nothing of its own to introduce is deleted (the client card no longer has a floating «timeline» heading).

## Counts next to a name (2026-12-31)
- A number beside a name is always in brackets and always built by `withCount(label, n)` (js/core/format.js): «الكل (2)», «عميل جديد (1)». Never «الكل 2», never a bare bold number.
- Grouped choices (stage filter): group rows (الكل / محتملون / فعليون) first, their stages under them with a small indent, no dash.
- «الكل (n)» in the clients filter = the clients in the chosen period; the employee / temperature / tag / unit filters narrow the table further (the table header says how many rows are shown).
- Interest level (hot / warm / cold): the name is «درجة الاهتمام» everywhere (column, badge, stats, filter «كل درجات الاهتمام»), from strings.js (`tempCol`, `tempAll`, `temp`); the «i» beside the filter explains each colour (`tempHelp`) and how it is counted.
- Never reuse a generic class name for a container: `.fsel` is the table column-filter select (with its own chevron), so a filter row called `.chips.fsel` grew a lone chevron. Container classes get specific names (`cfilters`). Every dropdown shows its own visible text, even when its value is the empty default («كل الأوسمة»).
- Quotes tab «أُرسل عن طريق»: empty channel = the link was created but no channel was chosen (dialog closed), a quote made before channels were recorded, or the record call failed; shown as «لم تُسجَّل القناة», never «غير محدد».
- Phone cell (phonecell.js, one component for every table): numbers start at the reading edge in one column, the call / WhatsApp icons are pinned at the END in a fixed place, with a constant gap that fits a +country-code number. Empty rows keep the same columns (dash + dim icons).

## Numbers and reordering (2027-01-01)
- Numbers with a range or a unit follow the page direction: in Arabic the small number sits first (right), then the big one, then the unit LAST (left); in English left to right. `.num` is `direction:inherit; unicode-bidi:isolate`, never `ltr`; build a range as the plain string «a - b unit» and let the bidi algorithm order it (wrap a foreign-language piece in `<bdi>`).
- Reorderable lists: two arrow buttons (up, down) beside the trash icon + finger/mouse drag with `dash/dragsort.js` (a `.dgrip` handle); never a «move up / down» item inside the actions drop-down.
- The clients table keeps its inline editing; a tap on a row opens the record pop-up (`.cdlg`), the same cells laid out as a form.
