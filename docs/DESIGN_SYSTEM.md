# Design system — minders News

**Since 2026-11-30 the product is called minders News** and uses the minders visual language (minders.kz): owner's decision. The layout grid from the approved TEMPO screenshots (desktop 1600, tablet 768, mobile 390) is unchanged; colours, type and components follow minders. Tokens and components live in `src/app/globals.css` (base + "minders theme layer"); the shell in `src/components/Shell.tsx`.

## Tokens
| Token | Value | Use |
|---|---|---|
| `--paper` / `--card` | #f7f8fc / #ffffff | page background / post cards |
| `--ink` | #0b1020 | text, active nav pill, primary buttons |
| `--ink-2` / `--ink-3` | #657087 / #8993a8 | secondary text / captions |
| `--rule` / `--rule-2` | #cfd7e6 / #e3e8f2 | section lines / row dividers |
| `--blue` `--violet` `--pink` | #275cff #7655ff #e726cc | accents; `--grad` (110°) for primary actions, chart highlight, solid tags; `--grad-text` for "news" in the wordmark |
| Radius | 999px pills, 22px cards, 14px inputs | |
| Font | system-ui stack (as minders.kz); headlines 700–750, tight tracking | post cards (PNG) use Onest Latin+Cyrillic |
| Kicker | uppercase, 0.22em tracking, blue "/" prefix | as "AI / PEOPLE / IDEAS" on minders.kz |
| Logo | `public/minders-mark.svg` (approved 40-dot mark; `minders-mark.png` for post cards) | wordmark "minders **news**" |
| `--nav-w` / `--rail-w` | 232px / 64px | expanded nav / icon rail |
| `--side-w` | 420px | right column (N4U[42], AIMos) |

## Type scale (desktop → tablet → mobile)
Wordmark 58/44/27 · weight 800 · tracking −0.045em. Lead headline 58/46/35 · 650 · line-height 1.04. Dek 20/20/18 · ink-2. Body 16 · line-height 1.72. Kicker 11.5 · uppercase · tracking 0.16em. Section title 18 (data) / 23 (right column). Stat 27 · 600.

## Layout
- **≥1200:** nav 232 (collapsible to rail, choice remembered) · content · right column 420 with a vertical rule that meets the masthead rule. Lead + three side stories; below them Finance · Projects · Progress in three ruled columns.
- **640–1199:** icon rail (expands as an overlay) · date line under the masthead · lead full width · side stories in a three-column row · then data (left) and N4U[42] + AIMos (right).
- **<640:** single column · menu button in the masthead opens a drawer · "Читать · N минут" row · side stories as arrow rows.

## Components
Nav item (active = solid ink) · kicker · lead · story · stat pair · sparkline · bars · project row with tag (`.tag.solid` = Блокер) · N4U view row (name | rule | sentence) · trio counters · line link · empty state (`.empty`) · inner page (`.page`, `.list`, `.tbl`).

## Deliberate differences from the mockups
- Mockup texts, numbers and weather were illustrative. The app shows real data or an explicit empty state; temperature is omitted because no weather source is connected.
- The footer line states edition date, version and generation mode instead of the mockup disclaimer.
- Lead paragraphs come from the real article and are longer than the mockup's.
- Icons: lucide (closest match to the mockup set).
