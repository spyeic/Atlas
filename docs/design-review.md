# Design review and redesign, December 2026

This covers the redesign of the homepage, the journey page and the stop view on desktop and phone. The map (Clarity basemap, blue road-following route), the place cards and pills kept in sync with the map, wheel and trackpad zoom, deep links and the offline fallback are unchanged in behavior.

Screenshots are in [`design-review/`](design-review/). The before and after pairs were captured from the production build at 1440×900 and 390×844 in Chinese:

| View | Before / after | Final |
| --- | --- | --- |
| Index | [desktop](design-review/before-after-desktop-index.webp) · [phone](design-review/before-after-mobile-index.webp) | [desktop](design-review/final-desktop-index.webp) · [phone](design-review/final-mobile-index.webp) |
| Journey | [desktop](design-review/before-after-desktop-journey.webp) · [phone](design-review/before-after-mobile-journey.webp) | [desktop](design-review/final-desktop-journey.webp) · [phone](design-review/final-mobile-journey.webp) |
| Stop | [desktop](design-review/before-after-desktop-stop.webp) · [phone](design-review/before-after-mobile-stop.webp) | [desktop](design-review/final-desktop-stop.webp) · [phone](design-review/final-mobile-stop.webp) |
| English, hover sync | | [stop, English](design-review/final-en-desktop-stop.webp) · [journey, English phone](design-review/final-en-mobile-journey.webp) · [card hover lights its pill](design-review/flow-1-card-hover.webp) · [phone, pill tapped](design-review/flow-5-mobile-stop.webp) |

## Sources and workflow

The skills were fetched into a scratch folder for this session. Nothing was installed into the project.

| Skill | Source | What was used |
| --- | --- | --- |
| Modern Web Guidance | Installed Google Chrome plugin 1.0.3 and the `modern-web-guidance` CLI | Guides retrieved earlier for container queries, carousels, motion, tabs and form factors, then `card`, `spinner`, `optimize-image-priority` and `natural-interactions`. These shaped the one-link cards with a stretched hit area, the focus ring on the card, `fetchpriority` on the first photo only, lazy images below the fold and reduced-motion handling. |
| frontend-design | `anthropics/skills` @ `6e83444`, `skills/frontend-design/SKILL.md` | The two-pass plan: tokens, a review against the brief, then the build and a self-critique from screenshots. Its list of generated-design tells drove most of the diagnosis. |
| UI/UX Pro Max | `nextlevelbuilder/ui-ux-pro-max-skill` @ `1edeab8`, `.claude/skills/ui-ux-pro-max` | Ran `scripts/search.py` (stdlib only, run locally). `--design-system` returned off-brief results twice: a dark motion-led style, then Swiss editorial with a pink accent. As the skill instructs, those were not applied. Domain searches did apply: `ux` (8px touch spacing, sticky header not hiding content, deep linking and back, 65–75 character lines), `color` (travel and journal palettes as reference only), `typography`, `style` and `--stack react`. The first `google-fonts` query was off-target; the retry returned Cabin, which was chosen. |
| design-taste-frontend (tasteskill 2.5.1) | `Leonxlnx/taste-skill` @ `952435f`, `skills/taste-skill` | Read `SKILL.md` and applied the parts that fit an app: real photographs lead, no decorative effects, one link and card style, visible focus, reduced motion. Ran its checker `scripts/consistency.mjs --quick --widths 1440,390` on the production build before and after the fixes. |
| design-review | `garrytan/gstack` @ `02c2f7a`, `design-review/SKILL.md` | Followed phases 1–7 and 9 by hand with Playwright: first impression, design system extraction (fonts, headings, touch targets), page-by-page audit against the 10-category checklist and hard rules, interaction flows, cross-page consistency, triage, fixes, then a re-audit. |

Not available here, and how each gap was covered:

- **gstack**: the Aside browser, `gstack-aside-repl` and `$B` are missing, and Bun is not installed, so the gstack scripts could not run. Playwright Chromium and WebKit ran the same steps instead. The gstack slop detector needs a separately installed `impeccable` engine and the user's consent to fetch it, so the AI-slop category was judged by eye against the skill's written list. Its telemetry, learnings, atomic commits and TODOS steps were skipped because this folder is not a git repository and no gstack state exists.
- **tasteskill**: the finish gate (`gate.mjs`), the palette, hero and moment dealers, the kit assets and the stop hook were not used. They would arm a company landing-page build and add kit files and marketing sections, which this brief rules out. The checker ran with `--page service`, the closest kind; no kind matches a personal map journal.

## Diagnosis of the previous design

First impression (gstack phase 1): the page said "an app shell bolted to a paper journal". My eye went first to the oversized "Milemark." wordmark (the project's former name), then to the map, then to a row of four big numbers. The trips themselves started below the fold on desktop. In one word: undecided.

- **Three looks at once.** A paper-journal masthead (high-contrast Instrument Serif and a terracotta full stop), broadsheet chrome (tracked ALL-CAPS mono labels, hairline rules, `A · B · C` meta strings), and the SaaS card kit (stops as identical bordered cards with the same shadow) were all present. frontend-design lists each of these as a generated-design default.
- **Five type voices.** System sans, Instrument Serif, IBM Plex Mono, Helvetica Neue and the Chinese system font each appeared. Small labels were 11–12px tracked mono.
- **Inverted hierarchy.** The index h1 was the 34px wordmark, while a 64px journey title sat on the next page. Section h2s were 11.5px labels, smaller than the h3 and h4 beneath them.
- **Numbering used as decoration.** The `01/02/03` plate numbers on cards and pills implied a sequence the trips do not have. The template stat row (3 · 479 英里 · 7 · 16) pushed the content down.
- **Repeated, empty visuals.** Six stop cards showed the same small route-shape thumbnail. The journey header had a boxed route glyph that duplicated the map beside it.
- **Mixed signals on the map.** The legend showed dashed lines for reconstructed and planned routes, but the map now draws every route as the solid blue line.
- **Phone.** About 45% of the first screen went to the masthead before the map. On the journey page the title only appeared after the map, the crumbs and a full-height cover.

## Art direction

**The map is the ground; the journal is a quiet reading sheet beside it.** One accent ties them together: the blue of the route line, which appears on the map, on the stop timeline's thread and numbered marks, on the selected day, and on links. Nothing else is coloured, so the photographs and the map carry the colour.

- **Colour.** The reading sheet uses warm, unbleached natural paper (`#f0ece4`) with a fine grain. Controls use a lighter leaf of the same paper (`#faf8f3`). Body ink is `#17212b`, secondary ink is `#3e464f`, links and selection use `#0b5fd0`, and map routes use `#0a7cff`. The sheet was first a pale grey-green (`#eaede6`); see [Paper ground revision](#paper-ground-revision) for why it changed.
- **Type:** Newsreader for reading and titles, set as an h1 → h4 scale where each level is smaller than the one above. Cabin, a humanist sans with a signage feel chosen from the UI/UX Pro Max font database, is bundled locally under the OFL and used for interface text: chips, buttons, pills and meta. Chinese falls back to Noto Serif SC or Songti for prose and to PingFang for interface text. Plex Mono is kept only for coordinates, which are data. There are no tracked ALL-CAPS labels.
- **Language** uses a fixed-width 中文 / EN control in the header. A raised paper background slides under the selected language. The edition and years stack on two lines in both languages. Where supported, the page cross-fades as the text changes. Reduced motion moves the selection and updates the text immediately.
- **Layout:** a 31rem reading sheet beside a full-height sticky map on desktop. On phones: a one-row header, a sticky map at 42% of the screen height, then the journal.
- **Index:** the tagline becomes the page's h1. The four big numbers become one sentence. Trips are photograph-first entries showing region, title, one meta line and the existing description. The trip numbers are gone from both the cards and the map pills.
- **Journey:** the cover photograph comes first; the index photo morphs into it through the existing view transition, the one authored motion. Then region, title, facts as wrapping items, and the lede. The day chips are pills that stay in reach while reading; once their bar sticks to the top it also carries the link back to the index (a trip without days keeps its crumbs at the top instead). When the chips would not fit on one row beside that link (longer journeys, and most journeys on phones), the bar shows a compact switch instead: a step either side of a dark pill naming the open day, which opens a list of every day with its date and title. The choice is measured, not set by a breakpoint, so translations and text size move it.
- **Stops:** a timeline rather than cards. Numbered marks sit on a blue thread, the same line the map draws, which is a real sequence. A thumbnail appears only when a stop has its own photograph. The open stop shows its photo in its own shape, credit, text, coordinates and neighbour links.
- **Photographs:** a two-column waterfall. Each photograph keeps its own shape, held between a 3:4 portrait and a 2:1 panorama, and in authored order drops into the shorter column. The list stays in authored order for keyboards, screen readers and the lightbox; `PhotoWall` measures the cards with ResizeObserver and positions them, and without it the list is a top-aligned two-column grid. The build measures every photo, so each card reserves its shape before the image loads.

## Review findings and fixes (gstack phases 3–9)

| # | Finding | Impact | Fix | Verified |
| --- | --- | --- | --- | --- |
| 1 | Three generated looks mixed, five type voices | High | One system: Newsreader, Cabin, mono only for coordinates; one accent | Font extraction now lists Newsreader, Cabin and the mono only |
| 2 | Heading scale inverted (h1 34px, h2 11.5px under larger h3/h4) | High | Tagline is the index h1; h2 1.5rem, h3 1.42rem, h4 1.15rem, journey h1 3.1rem; phone scale adjusted | tasteskill `heading-scale`: 2 FAIL before → 0 after |
| 3 | Trips below the fold; stat row and oversized wordmark first | High | Compact header, tagline, one-sentence totals, first photo on the first screen | [desktop](design-review/before-after-desktop-index.webp), [phone](design-review/before-after-mobile-index.webp) |
| 4 | Stops as identical cards with repeated locator thumbnails | Medium | Blue-thread timeline; thumbnail only for real photos | [journey](design-review/before-after-desktop-journey.webp) |
| 5 | Decorative `01/02/03` numbering on trips and pills | Medium | Removed; numbering kept only for stops in a day | Pills read the title only |
| 6 | Legend dashes disagree with the solid route on the map | Medium | Legend and facts list the route type as text | Index and journey views |
| 7 | Secondary text 6.95:1, short of the checker's 7:1 for body text | Medium | `--ink-2` darkened to `#46515c` | tasteskill `text-contrast`: 2 → 0 |
| 8 | Duplicate count ("3条路线" beside the totals sentence) | Polish | Removed the aside | Index |
| 9 | Dates and length wrapping mid-value in a three-column grid | Polish | Facts wrap as whole items | [journey](design-review/final-desktop-journey.webp) |
| 10 | Phone journey title pushed below the fold by a 3:2 cover | Medium | 16:9 cover on phones | [phone journey](design-review/before-after-mobile-journey.webp) |
| 11 | Map pills 28px tall on touch screens | Medium | 34px pills with a 5px larger hit area on coarse pointers; dots keep a 40px area | Phone flow taps pass |
| 12 | Mixed spacing between digits and Chinese counters ("3天" beside "479 英里") | Polish | One space everywhere ("3 天", "第 2 天") | Index, journey, chips |
| 13 | Map caption chip in tracked mono caps | Polish | Sentence-case "you are here" chip: trip › day › stop | Desktop journey and stop |

## Checker results kept as not applicable, with reasons

tasteskill's checker went from 30 to 28 FAILs at 1440 and from 8 to 6 at 390. What remains are checks for a company landing page, or cases I checked by hand and judged to be false positives:

- **Not applicable to this page type:** `hero-fill`, `hero-screen`, `one-section`, `section-height`, `cta`, `nav`, `effects-fit`, `pinned` and `container-edges`. They assume a hero, then one marketing section per screen and centred edges. This page is a sheet beside a pinned map. That is the gstack "Experience / Read" mode, and its own rules allow it.
- **`links`:** the `#/trip/…` hash routes are real app routes that the router resolves.
- **`focus-ring`:** the card and stop links hand their focus ring to the whole card through `:has(:focus-visible)`, following the Modern Web Guidance card guide. Headings focused by script use `tabindex="-1"` without a ring, as before.
- **`tap-size`:** the title links carry a stretched hit area that covers the whole card.
- **`collide` at 320px:** text scrolling under the sticky map.
- **`flush`:** measured to the legend rule, which is 40px away in the browser.
- **`map-link`:** the OpenStreetMap attribution link.

## Interaction checks (gstack phase 4)

These ran in Playwright on the production build; all 19 passed:

- Hovering a card lights its pill, and hovering a pill rings its card.
- Wheel and trackpad zoom works on the map (scale went from 50 to 30 mi).
- A pill click opens the journey with the heading focused.
- The day chip, the stop row and the neighbour link each produce a deep link, and the stop pill shows it is selected.
- The language toggle keeps the URL and the English place names. Back walks the history.
- The lazy third photo loads when scrolled into view.
- On a phone: no sideways scroll, a card tap opens the journey, and a pill tap opens the stop.
- Every phone control is at least 44px tall.
- No page errors on either.

Goodwill (gstack heuristic): 70 → 90. The top task, choosing a trip, is now on the first screen (+10); direct links and back behaviour save steps (+5 +5). No drains were found.

## Verification

- `npm run typecheck`, `npm run lint`, `npm test` (12 tests) and `npm run build` pass.
- `npm run test:e2e` passes in Chromium and WebKit: 27 passed, 1 Chromium-only evidence test skipped in WebKit. That run used the production preview on port 4173.
- In WebKit, when the map cancels a third-party tile request mid-flight (a fast camera move or a reload), the browser reports it as a failed access-control check. MapLibre leaves that rejection unhandled. The tests now ignore exactly that message from the two tile hosts; any other page error still fails a test.
- Not checked: Firefox, which fails to launch in this environment as before; real phones; and screen-reader passes.

## Paper ground revision

A follow-up pass in December 2026 changed the reading sheet from a sage-green paper to a warmer natural paper, and added the frame for the map covers on the index.

| View | Before / after | Final |
| --- | --- | --- |
| Journey | [desktop](design-review/paper-before-after-desktop-journey.webp) · [phone](design-review/paper-before-after-mobile-journey.webp) | [stop, desktop](design-review/paper-final-desktop-stop.webp) |
| Index | | [desktop](design-review/paper-final-desktop-index.webp) · [phone](design-review/paper-final-mobile-index.webp) · [desktop, WebKit](design-review/paper-final-webkit-desktop-index.webp) |
| Map cover states | | [hover · keyboard focus · forced colours](design-review/paper-map-cover-states.webp) |

These were captured from the Vite dev build in Chromium (and WebKit where noted) at 1440×900 and 390×844 in Chinese, with reduced motion so the opening does not cover the page.

### Why

Beside the map's warm off-white land (`#f4f2ed`), the green-grey sheet read as tinted rather than as paper. It also cooled the photographs and the map covers. The new sheet takes the map's own hue family and sits one step darker, so the map is still the lit ground and the journal still reads without glare. The lightness of the sheet is unchanged (OKLCH L 0.94).

### Palette

Every paper neutral now shares one warm hue (OKLCH h ≈ 85) and steps down in lightness. The ink stays blue-black, the colour of the route's pen, and pairs with the route blue. Secondary ink drops a little blue so it does not look cold on warm paper.

| Token | Before | After | OKLCH after | Role |
| --- | --- | --- | --- | --- |
| `--raised` | `#f5f7f2` | `#faf8f3` | 0.979 0.007 89 | Controls (the photo dialog later moved to `--darkroom`) |
| `--sheet` | `#eaede6` | `#f0ece4` | 0.944 0.012 85 | The reading sheet |
| `--tint` | `#dfe4da` | `#e8e3d9` | 0.917 0.015 85 | Image placeholders, code |
| `--line` | `#d5dacf` | `#ded8cd` | 0.884 0.016 83 | Hairlines and rules |
| `--line-strong` | `#b5bdb2` | `#beb6a9` | 0.779 0.020 80 | Control borders, tags, dimmed stop marks |
| `--ink-2` | `#3f4a54` | `#3e464f` | 0.390 0.019 251 | Secondary text |

These were left unchanged: `--ink` (`#17212b`, which the map pins also read), `--route`, `--accent`, `--wash`, the grain, and every colour inside the map.

Contrast after the change, as WCAG ratios:

| Foreground | on `--sheet` | on `--raised` | on `--tint` | Before, on the sheet |
| --- | --- | --- | --- | --- |
| Ink `#17212b` | 13.8 | 15.4 | 12.7 | 13.8 |
| Secondary ink `#3e464f` | 8.1 | 9.0 | 7.5 | 7.7 |
| Accent text `#0b5fd0` | 5.0 | 5.6 | 4.6 | 5.0 |
| Route graphics `#0a7cff` | 3.3 | 3.7 | 3.1 | 3.3 |

Every pair is at least as strong as before. Secondary text stays above the 7:1 the checker asked for, including on the tint, and route graphics stay above 3:1. Control borders keep their step from the sheet (1.7:1, previously 1.6:1). As before, chips and buttons are identified by their labels rather than by their borders.

### Texture and accommodations

The grain is unchanged. It is mid-grey noise blended with `soft-light`, so it keeps the paper's hue and average tone, and it appears only where `background-blend-mode: soft-light` is supported. It is removed under `prefers-contrast: more` and `forced-colors: active`. The grain was present by default on all three views in Chromium and WebKit. With more contrast and with forced colours, emulated in Chromium, `background-image` was `none`.

### Map covers on the index

Trips without a photograph now show a plate of their own map. The map module renders it as `.journey__photo.journey__map-cover`, which contains a full-size `svg` or `canvas`. The stylesheet only frames that plate:

- The drawing fills the 3:2 frame edge to edge (`position: absolute; inset: 0`), clipped to the shared 6px radius. The tint shows while it loads.
- The plate stays inside the sheet's gutter instead of bleeding to the sheet's edge. At the edge it would sit flush against the live map and read as part of it, on desktop beside the map and on phones under the sticky map.
- A 1px inset hairline (ink at 14%) is drawn over the plate in `::after`, so its pale land and water do not run into the paper. In forced colours, where box shadows are dropped, a `CanvasText` border takes its place.
- Hover sync and focus are unchanged: hovering a card or its map pill rings the plate in route blue, and keyboard focus rings the whole card.
- The stylesheet sets no colours inside the plate. The live map in `src/map/` is not restyled.

### Modern Web Guidance

The `modern-web-guidance` CLI (1.0.3) returned `color`, `visual-effects` and `visually-texture-content` for searches on palette contrast, paper texture and forced colours. Those guides shaped four decisions. Contrast was checked for every text and graphic pair rather than relying on `prefers-contrast`. `color-mix()` uses `in oklab`, which avoids the hue shift Chromium applies to low-chroma colours mixed in OKLCH. The forced-colours case gets a system-colour border instead of a box shadow. `forced-color-adjust: none` was not used. The texture guide's mask approach was not adopted, because the existing soft-light grain already keeps the paper's tone.

### Verification

- `npm run typecheck`, `npm run lint`, `npm test` (14 tests) and `npm run build` pass.
- In Chromium and WebKit, at 1440×900 and 390×844, the index, journey and stop views show no page errors and no sideways scroll. The map cover measures exactly its frame: 431×287 on desktop and 350×233 on the phone.
- axe (WCAG 2.2 A/AA tags) reports no violations on the index, the Oregon Coast journey or the Cannon Beach stop. One early scan of the journey page flagged map markers that were still rendering; a rerun was clean.
- Not checked: Firefox, real phones and Windows High Contrast. Forced colours were only emulated in Chromium.

## Private photographs and the photo dialog

| View | Evidence |
| --- | --- |
| Password form | [English and Chinese, 1440 to 320, error and unlocked](design-review/private-form.webp) |
| Photo dialog | [one frame, four photographs, desktop and phones](design-review/photo-dialog-anchors.webp) |

### Why

The locked section was a raised card with a lock and a two-line paragraph, a stacked label, a full-width field and a separate button. That was five pieces of furniture and a paragraph around one password. Once unlocked, a sentence repeated what the page already showed.

The dialog was a paper card that took its size from the photograph. The bar holding the caption and the buttons wrapped under it. Each portrait, panorama or longer caption changed the card's width and height and moved the buttons, so a second click on "next" could miss.

### Private photographs

- **Locked:** the section heading (with a small padlock where the count usually sits) and one row: the visible label **Password / 密码**, the field, and a dark **Unlock / 解锁** pill. The lede and the card are gone. The button's spoken name is still "Unlock photographs" / "解锁照片", which contains the visible word, so the heading does not have to be repeated on screen.
- **Field:** a leaf of raised paper with the warm grey field border (3.5:1 on the sheet, 3.8:1 on the leaf) and the show-password toggle inside it. Focus rings the whole field, not the input inside it. `autocomplete="current-password"`, the hidden username for password managers, `aria-invalid`, `aria-describedby` and the polite status line are unchanged.
- **Narrow forms:** the form is an inline-size container. Below 20rem (a 320px phone) the label moves above the field, so the field keeps room to type. The field and the button always share a row.
- **Errors:** one line under the field, aligned with its text, with the mark and the warning red: "Enter the password.", "Incorrect password.", "Could not load the photographs. Try again." (请输入密码。/ 密码不正确。/ 照片无法载入，请重试。).
- **Working:** the word and a small ring share one grid cell, so the button keeps its width and nothing in the row shifts. The ring turns in 0.9s, or in 4s with reduced motion, so it still shows that work is happening. The spoken name becomes "Unlocking…", and the status line announces it.
- **Unlocked:** "Lock again" sits on the heading line beside the count, and the explanatory note is gone. The wall follows directly.

### Photo dialog

- **A fixed frame:** the dialog fills the viewport (`inline-size` and `block-size: 100%`, no max sizes) on the dark ink ground `--darkroom` (`#0f161d`). Nothing inside it can resize it.
- **Anchors:** close sits in the top-right corner. On wide or landscape screens (`min-width: 40rem` or `orientation: landscape`), previous and next sit in 2.75rem side rails at the frame's vertical middle. On portrait phones they sit in the bottom corners, within thumb reach, with close in its own top row. The edge inset is 0.75rem, up to 1.5rem on large screens, and respects safe-area insets.
- **The photograph:** the stage between the controls is a size container (`container-type: size`), so its box comes from the frame alone. With a measured size, the image is `min(100cqi, 100cqb × ratio, its own width)` wide, with the matching aspect ratio, so it is whole and correctly sized before it loads, and never upscaled. Without a measured size it is held within `100cqi` × `100cqb`. The image is keyed by source, so a new photograph never shows the previous one's pixels in its box.
- **Caption line:** the counter, the Private stamp and the caption (or the description) have their own row at the bottom of the figure, at least one control high. A long caption takes height from the stage, not from the controls. The line is a polite live region, so stepping announces the new caption.
- **Controls:** 44px discs with a hairline paper border and a faint paper fill, icon-only with their existing names (Previous photograph, Next photograph, Close), drawn with the day switch's pen. Focus uses the route blue, which is 4.6:1 on the dark ground. The accent would be only 3.1:1.
- **Dismissal and focus:** Esc and the back gesture close the dialog as before, and focus returns to the opener. A press that starts and ends on the dark ground (the frame, the stage around the photograph) closes it. A click on the photograph, the caption or a control does not. Arrow keys step, and focus stays on a step button while the photograph changes.
- **Motion:** the frame fades up in 0.2s with `prefers-reduced-motion: no-preference`; otherwise it is simply there. No control ever animates or moves.
- **Colour:** caption text `#f3efe7` is 15.9:1 on the ground; counter and stamp `#b8b1a5` are 8.6:1; control borders 3.1:1. In forced colours the frame becomes Canvas and the discs take system colours.

### Modern Web Guidance

The `modern-web-guidance` CLI returned `dialog`, `light-dismiss-a-dialog`, `prevent-page-scroll-under-modal-dialog`, `autofill-sign-in-form`, `forms`, `form-factor-adaptation` and `spinner`. These shaped the following:

- The native modal `<dialog>` is kept, with no ARIA dialog roles or focus trap added.
- `overscroll-behavior: contain` is set on the dialog, with `overflow: hidden` and `overscroll-behavior: contain` on `::backdrop`.
- The page does not lock `html` or `body` scrolling.
- The light-dismiss fallback tests where the press happened, instead of trusting `event.target` alone. `closedby="any"` is not used, because the dialog now covers the viewport and there is no backdrop to click.
- The submit button keeps a visible label, the toggle keeps `aria-pressed`, and errors keep both a mark and words.
- 44px targets are used on touch, and container queries handle the component's own width.
- The spinner slows rather than stops with reduced motion.

### Verification

- `tests/e2e/photo-layout.pw.mjs` serves Sedona through a loopback Vite server. Its private collection is a sealed stand-in: Bell Rock with a long caption, a 4:1 panorama, a 3:8 strip, a 320×200 image and one with no caption or measured size.
- Dialog checks use bounding boxes in viewports of 1440×900, 1024×640, 768×1024, 390×844, 320×568, 844×390 and 568×320. The test walks all ten photographs and checks the following:
  - The dialog equals the viewport and does not scroll.
  - Previous, next and close keep their first box within 0.5px and stay at least 44px.
  - The photograph lies inside its stage and the viewport, overlapping no control or the caption.
  - The photograph keeps its ratio within 1%, is not upscaled, and fills the stage in one direction.
  - The controls are on the side rails at mid-height, or in the bottom corners on portrait phones.
- Further dialog checks cover:
  - turning a phone between portrait and landscape
  - keyboard stepping, focus on open and return
  - dark-ground versus photograph and caption clicks
  - reduced motion
  - touch-emulated taps
  - axe (WCAG 2.2 A/AA tags) on the open dialog in English and Chinese
- The form is checked in English and Chinese at 1440, 390 and 320:
  - The visible text is exactly the heading, the label and "Unlock".
  - The label, field, toggle and button are on one row, with the label above at 320.
  - The input is at least 96px and the page does not scroll sideways.
  - The button keeps its width while working.
  - The error is one line under the field.
  - "Lock again" shares the heading line once unlocked.
- Results: 32 passed in Chromium and WebKit (16 each). The existing atlas, language and journey cover specs (34) passed against a production build. In Chromium, the axe scans in `private-photos.pw.mjs` passed for the locked and unlocked section. `npm run typecheck`, `npm run lint`, `npm test` (23 tests) and a production build pass.
- Not checked: Firefox (not installed here), real phones and screen readers. Forced colours were only emulated in Chromium.
