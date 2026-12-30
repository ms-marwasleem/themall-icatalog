# iSALES style system

One set of tokens and components for the tool **and** the dashboard. Source of truth: `css/tokens.css` (colours per theme) and `css/system.css` (sizes, roles, components; loaded last).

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

## Rules
1. Add new sizes/colours as tokens first, then use them.
2. Scroll only where the content needs it: vertical panels use `overflow-x:hidden; touch-action:pan-y`; tables scroll in both directions.
3. Sticky table headers must have an opaque background and a z-index above the rows.
4. UI wording: formal Arabic (فصحى), addressed to a male user.

## Dashboard structure (2026-12-30)
- Four sections with inner tabs (max 5 each): نظرة عامة، CRM (العملاء، المهام، عروض الأسعار، طلبات الكتالوج، إحصائيات التحويل)، المشروع (الوحدات، مراحل الطرح، الخطط وأسعار المتر، مواقع الوحدات، المشروع)، الفريق والإدارة (الموظفون، التقارير، الإعدادات). Groups live in `js/ui/dash/index.js` (`GROUPS`); a section or tab the user has no permission for is hidden.
- Table cells are never open boxes: a pen opens the editor with ✓ / ✗ (`penCell` in `dash/table.js`, `penField` in `dash/phonecell.js`). Sensitive changes ask «من X إلى Y» first; after saving a toast «تم الحفظ» with «تراجع» appears.
- Message templates: defaults by the admin (Settings tab), personal copy per user (`user.tpl`, edited in «حسابي»); logic in `js/core/templates.js`.
