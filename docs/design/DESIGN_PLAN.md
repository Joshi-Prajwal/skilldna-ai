# SkillDNA AI: design plan

Status: approved on 2026-11-14. Steps 0 to 6 are done (bug fixes, tokens, fonts, primitives and the `/#/design` style guide, app shell, source cards and score gauge, dashboard, report page and onboarding), as are step 9 (admin tables) and step 10 (landing page, login and register; the 3D hero was not built); see section 9 for the decisions taken.
Written 2026-11-14 against branch `v3-finish`.

**The idea in one line.** Every skill is a *claim* until a second source confirms it. The interface should make that visible everywhere: a claim is one strand, a confirmation is the second strand, and each source has its own colour that never changes.

**Inspiration, and what is and is not taken from it.** Two reference sites were studied for structure and feeling only. From an education-product site: calm authority, centred sentence-case headlines, product screens framed by bold colour blocks, four pastel colour-coded cards with a round "+" button, audience tabs, a numbered multi-step form, an FAQ accordion, a full-width call-to-action band. From a learning-app site: alternating dark-navy and pastel bands, one serif accent word per headline, illustrations tied to the copy beside them, a zigzag learning path with locked and unlocked nodes, streak badges and friendly micro-copy, a comparison table with one highlighted column, and a pill button with a thick bottom edge. Nothing is copied: no assets, logos, mascots, fonts, illustrations or wording. Every illustration in this plan is drawn from SkillDNA's own subject (strands, rungs, sources).

**How the "before" state was captured.** 68 screenshots in `docs/design/before/`: 17 views at 390 px and 1440 px, in light and dark themes. File names are `NN-view--WIDTH-THEME.png`. They were taken with the Playwright library driving the installed Chrome (the Playwright MCP server was not loaded in the session), against a local backend with a scratch database holding only synthetic users and documents. They were captured with `prefers-reduced-motion: reduce` so that full-page captures show content in its final state; items marked *(reduced motion)* below must be re-checked with motion on before they are treated as bugs in the normal experience.

---

## 1. Audit of the current UI

### 1.1 What is already good and stays

- The helix metaphor and the "claimed vs verified" language. It is the product's identity.
- The token system in `src/index.css` and the rule that components never use raw colours.
- The `ui/` primitives (Button, Card, Badge, Panel, PageHeader, EmptyState, Skeleton, Toast, ErrorBoundary) and the layer rules in `docs/ARCHITECTURE.md`.
- Honest, specific copy: the identity check, the "why it was not counted" messages, the mock-exam rules, "Be honest with yourself".
- Dark theme coverage: every page has one and nothing was unreadable in it.
- No horizontal page overflow at 390 px on any page, and no console errors on any page.
- The exam screen has no motion. That stays.

### 1.2 Problems seen in the screenshots

| # | Where | What | Severity | Screenshot |
|---|---|---|---|---|
| B1 | Every signed-in page, 390 px | The header shows the logo, one clipped nav label and the avatar. The other links are off-screen in a scroll strip with no hint that it scrolls. There is no menu. | High | `04-…--390-*`, `09-…--390-*` |
| B2 | Every page | The floating helper button sits over content: over card text on mobile, mid-page on desktop. It has no fixed, safe position. | High | `04-…--390-dark`, `09-admin-users--390-dark` |
| B3 | Landing, 1440 px | About 650 px of empty page between "Four sources go in" and the dark band *(reduced motion)*. The pinned-steps section reserves its height but has nothing in it. | High | `01-landing--1440-light` |
| B4 | Landing | The comparison counters read "0 source", "0 sources", "~0 / 100" *(reduced motion)*. With reduced motion the count-up never runs, so the final numbers never appear. This breaks our own reduced-motion rule. | High | `01-landing--1440-light`, `--390-light` |
| B5 | Register and login, 1440 px | The right half of the screen is an empty dark panel *(reduced motion)*. | Medium | `03b-…--1440-light` |
| B6 | Dashboard report, light theme | The skill names on the bar chart's axis are so pale they are nearly invisible. They are fine in dark theme. | High | `04-…--1440-light` |
| B7 | Dashboard, 390 px | The four source score cards are clipped on the right ("/ 30" is cut off). | Medium | `04-…--390-dark` |
| B8 | Admin, 390 px | The users table only shows the first column and part of "Role". Status and the action buttons need a sideways scroll nobody will find. | High | `09-admin-users--390-dark` |
| B9 | Admin | The top-skills chart labels only every second bar. One tile reads "1 admins". Three action buttons per row wrap onto two lines at 1440 px. | Medium | `09-admin-users--1440-light` |
| B10 | Dashboard, mock, admin | Three date formats on screen at once: `2026-11-14`, `11/14/2026`, and "Saturday, November 14". | Medium | `04-…`, `07-…`, `09-…` |
| B11 | Daily | The role selector defaults to "Full-Stack Developer" although the user's target role is "Backend Engineer". The plan page gets it right. | Medium | `06-daily--1440-light` |
| B12 | Report vs plan | Skill names are lowercase in the report ("python", "fastapi") and title case in the plan ("Python", "FastAPI"). | Low | `04-…`, `05-…` |
| B13 | Register | The name placeholder and one validation message use a real person's name. Placeholders should be obviously fictional. | Medium | `03-register--*` |
| B14 | Register, daily, mock | Disabled primary buttons are pale teal with white text: hard to read, and they look "loading" rather than "not yet". | Medium | `03b-…`, `06-…`, `07-…` |
| B15 | Report | Source colours do not match the palette in section 2: resume is teal and GitHub is violet today. | Medium | `04-…--1440-light` |
| B16 | Whole app | Fonts come from Google Fonts through a CSS `@import`, which blocks rendering and calls a third party on every visit. | Medium | `src/index.css` line 1 |
| B17 | Dashboard, 390 px | The page is 6,100 px tall: three feature cards, four upload cards, the identity list and the whole report in one column. | Medium | `04-…--390-*` |
| B18 | Whole app | Both GSAP (45 kB gzip) and Framer Motion (41 kB gzip) ship, although the docs say all animation uses GSAP. | Medium | build output |
| B19 | Admin | "Last sign-in" is "—" for someone who registered and never signed in again. Registration should count. | Low | `09-admin-users--1440-light` |
| B20 | Headline | The italic word in the landing headline is a slanted sans-serif, not a real italic. | Low | `01-landing--*` |

### 1.3 Page by page

| Page | Keep | Change |
|---|---|---|
| **Landing** | Headline idea, the helix, the four-step pipeline, the single honest claim per section, the college credit in the footer. | Centre the hero. Replace the empty pinned band (B3) with four source cards. Fix the counters (B4). Add: who it is for (tabs), how scoring works (interactive), FAQ, call-to-action band, a real footer. |
| **Login / Register** | Split layout, live password rules, Gmail explanation. | Fill the right panel (B5) with the strand illustration and three plain promises. Fictional placeholder (B13). Clearer disabled state (B14). |
| **Dashboard** | Greeting, the three practice cards, the identity check, the score breakdown formula. | Reorder around one question: "what should I do next?". Score and next step first, evidence second, practice third. Sections become tabs on mobile (B17). Source cards recoloured (B15) and made the page's signature. |
| **Report** (today part of the dashboard) | Bar chart, strengths and gaps, the written roadmap. | Its own route, so it can be linked and later shared. Fix axis contrast (B6). Each skill shows its strands: which sources back it. |
| **Plan** | Phases with locks, hour estimates, "why this matters", plan history. | The phase list becomes the zigzag path map. The current detail cards open from a node. |
| **Daily** | One question, streak, reminders that are off by default. | Default to the target role (B11). Streak badge, a 30-day strip, friendlier result state. |
| **Mock exam** | Rules panel, consent checkboxes, no motion in the exam. | Setup becomes a three-step stepper: format, role, agree. Role grid becomes a searchable list on mobile. |
| **AI interview** | Turn-by-turn flow, integrity explanation. | Clearer transcript layout, progress dots, a scorecard that uses the gauge. |
| **Profile** | Tabs, achievements, role fit, data export. | Achievements become badges with locked and earned states. Settings grouped. |
| **Admin** | Tiles, three charts, three tabs, confirmation before delete. | Cards instead of a table on mobile (B8). Row actions in a menu. Chart theme. Fix B9, B19. |

---

## 2. Design tokens

All tokens live in `src/index.css` under `@theme`, as today, so Tailwind utilities are generated from them and the dark theme only redefines variables. Token names below are the CSS variable names.

### 2.1 Evidence-source palette (exactly as specified)

| Source | Token | Base | Pastel card (light) | On dark theme | Card on dark theme | Text on light* |
|---|---|---|---|---|---|---|
| Resume | `--color-resume` | `#6C5CE0` | `#E3E0FA` | `#9C8EFF` | `#272552` | `#5546C4` |
| GitHub | `--color-github` | `#0F9E8E` | `#CFEDE8` | `#3CCFB4` | `#15393A` | `#0A7065` |
| LinkedIn | `--color-linkedin` | `#2F6FEB` | `#DCE8FD` | `#7AA7FF` | `#16294D` | `#2459C7` |
| Certificates | `--color-certificate` | `#F2A900` | `#FDF0CC` | `#FFC53D` | `#3A2E0B` | `#8A5D00` |
| Gap | `--color-gap` | `#E85D4C` | `#FBE2DE` | `#FF8270` | `#3B2120` | `#B03526` |

\* The base colours are for fills, strands, chart marks and icons. Amber, teal and coral are too light for small text on white, so each source has a darker "text" shade for words on light backgrounds. These are the final values from step 1: every text shade measures at least 4.5:1 on the page, on a card and on its own pastel card, in both themes, and `src/test/tokens.test.js` keeps it that way. The pastel and dark values for violet, teal and coral are the ones the app already used, so nothing changed on screen. Two text shades were darkened from the first proposal to pass on their pastel cards (GitHub and Gap).

**Amber needs help on light backgrounds.** `#F2A900` on the page background is 1.9:1, below the 3:1 needed for a mark to be seen. On a light background an amber mark always gets an outline in the amber text shade, or a label.

Variants per source: `--color-resume`, `--color-resume-soft` (pastel card), `--color-resume-text`. The dark theme redefines all three.

**Meaning that follows from the palette.** Violet is the resume, where claims come from. Teal is GitHub, where proof comes from. That keeps the existing helix language intact: a violet strand is a claim, a teal rung is a confirmation. Teal therefore stays the colour of "verified" and of the primary action. Coral is only ever a gap or an error. Blue and amber are only ever LinkedIn and certificates. A colour never means two things on one screen.

### 2.2 Neutrals and bands

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-paper` | `#F6F7F4` | `#0D1117` | page background |
| `--color-paper-dim` | `#ECEEE8` | `#151B23` | quiet band |
| `--color-surface` | `#FFFFFF` | `#161C25` | cards, inputs |
| `--color-ink` | `#10151A` | `#E6EAF0` | text |
| `--color-ink-soft` | `#4A5158` | `#97A2B1` | secondary text |
| `--color-line` | `#D8DBD3` | `#2A313C` | borders |
| `--color-navy` | `#0E1A2B` | `#0A121E` | dark band (same in both themes, slightly deeper in dark) |
| `--color-on-navy` | `#F2F5F9` | `#F2F5F9` | text on the dark band |
| `--color-action` | `#0A7065` | `#3CCFB4` | primary button face. Deeper than the GitHub teal, because white on `#0F9E8E` is only 3.3:1. |
| `--color-action-edge` | `#075048` | `#22917E` | primary button bottom edge |
| `--color-on-action` | `#FFFFFF` | `#0D1117` | label on the primary button (6.0:1 light, 9.7:1 dark) |
| `--color-focus` | `#2F6FEB` | `#7AA7FF` | focus ring (blue, so it is visible on teal buttons) |

Existing tokens `helix-teal`, `helix-violet`, `signal-coral` are aliases of `github`, `resume`, `gap` until every component uses the new names, then they are removed. A pixel comparison of all 68 views before and after step 1 showed no change beyond run-to-run noise.

### 2.3 Radii, shadows, spacing, layers

| Group | Tokens |
|---|---|
| Radius | `--radius-control: 16px` (inputs, small cards), `--radius-card: 24px` (cards, panels), `--radius-block: 32px` (hero blocks, colour frames), `--radius-pill: 999px` (buttons, chips, badges). Utilities: `rounded-control`, `rounded-card`, `rounded-block`, `rounded-pill`. Named by use because Tailwind already has `rounded-md/lg/xl` with other sizes, and overriding those would have resized every existing corner. |
| Shadow | `--shadow-1: 0 1px 2px rgb(16 21 26 / 0.06)` (resting card), `--shadow-2: 0 6px 20px rgb(16 21 26 / 0.08)` (raised, hover), `--shadow-3: 0 18px 48px rgb(16 21 26 / 0.16)` (modal, drawer). Dark theme uses borders instead of shadows, as today. |
| Spacing | 4-point scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section padding: 64 on mobile, 96 on tablet, 128 on desktop. Page gutters: 24, then 40 from 768 px. Content widths: 720 (reading), 1040 (app), 1200 (landing). |
| Layers | `--z-base: 0`, `--z-raised: 10`, `--z-sticky: 100` (header), `--z-fab: 200` (helper button), `--z-drawer: 300`, `--z-modal: 400`, `--z-toast: 500`, `--z-tooltip: 600` |

### 2.4 Motion

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 80 ms | button press |
| `--dur-fast` | 140 ms | hover, focus, chip toggle |
| `--dur-base` | 240 ms | tabs, accordion, tooltip |
| `--dur-slow` | 420 ms | modal, drawer, card reveal |
| `--dur-story` | 800 ms | score count-up, strand draw |
| `--ease-arrive` | `cubic-bezier(0.22, 1, 0.36, 1)` | things arriving |
| `--ease-move` | `cubic-bezier(0.65, 0, 0.35, 1)` | things moving on screen |
| `--ease-press` | `cubic-bezier(0.3, 0, 0.5, 1)` | button press |

Rules: one animated idea per viewport; nothing loops except the hero helix; scroll-linked motion only on the landing page; the exam and interview screens have none. All GSAP work goes through `lib/motion.js`, built on `gsap.matchMedia()` with a `(prefers-reduced-motion: no-preference)` condition, so the reduced-motion branch sets final states instead of skipping them. That is the fix for B3, B4 and B5.

---

## 3. Type

### 3.1 Families (all self-hosted, all open-licensed)

| Role | Family | Files | Notes |
|---|---|---|---|
| Display | Space Grotesk | variable, weights 400–700, Latin subset | headlines, buttons, numbers in tiles |
| Body | Inter | variable, weights 400–600, Latin subset | paragraphs, forms, tables |
| Mono | IBM Plex Mono | 400 and 500, Latin subset | eyebrows, data, timestamps |
| Accent | Instrument Serif Italic | one file, Latin subset | **one word per headline**, nowhere else |

Fonts are installed as npm packages (`@fontsource-variable/space-grotesk`, `@fontsource-variable/inter`, `@fontsource/ibm-plex-mono`, `@fontsource/instrument-serif`), so the files are bundled and served from our own origin. The Google Fonts `@import` is removed (B16). `font-display: swap`; the display and body files are preloaded; mono and the serif are not. Fallback stacks use `size-adjust` so text does not jump when the font arrives.

The accent rule is strict: exactly one word, in the largest headline of a section, set in the serif italic and in a source colour. "Your skills, *verified*, not just claimed." It is never used in buttons, body text or the app's working screens.

### 3.2 Scale

| Token | Size / line height | Family and weight | Use |
|---|---|---|---|
| `display-xl` | clamp(44px, 6.2vw, 80px) / 1.02 | Space Grotesk 600, tracking −0.02em | landing hero |
| `display-lg` | clamp(34px, 4.4vw, 56px) / 1.08 | Space Grotesk 600 | section headlines |
| `display-md` | clamp(26px, 3vw, 36px) / 1.15 | Space Grotesk 500 | page titles |
| `title` | 22px / 1.3 | Space Grotesk 500 | card titles |
| `body-lg` | 18px / 1.6 | Inter 400 | lead paragraphs |
| `body` | 16px / 1.6 | Inter 400 | default |
| `body-sm` | 14px / 1.5 | Inter 400 | secondary |
| `label` | 13px / 1.3 | Space Grotesk 500 | buttons (sm), chips |
| `eyebrow` | 11px / 1.2, tracking 0.18em, uppercase | IBM Plex Mono 500 | section labels |
| `data` | 13px / 1.4, tabular numbers | IBM Plex Mono 400 | table cells, dates |
| `score` | clamp(48px, 7vw, 88px) / 1 | Space Grotesk 600, tabular numbers | the SkillDNA score |

Headlines are sentence case. Body text never goes below 14 px; mono never below 11 px and only for labels.

---

## 4. Component inventory

States listed for every interactive component: **default, hover, focus, active, disabled, loading, error**. Focus is always the same ring (section 6). "—" means the state does not apply.

| Component | Purpose and variants | Default | Hover | Focus | Active | Disabled | Loading | Error |
|---|---|---|---|---|---|---|---|---|
| **Button** | `primary`, `ink`, `ghost`, `danger`; sizes `sm` 36, `md` 44, `lg` 52 px tall; pill | Primary: action face with a 4 px darker bottom edge (3 px on `sm`), drawn as a box-shadow so layout never shifts | face lightens 4%, edge unchanged | ring | moves down 3 px and the edge shrinks to 1 px, 80 ms; no movement with reduced motion, the edge just disappears | face `line`, text `ink-soft`, no edge, `not-allowed` (fixes B14) | spinner replaces the icon, label stays, width fixed, `aria-busy` | — (errors go to Toast or the field) |
| **Card** | Surface; tones `default`, plus one per source; radius 24 | border `line`, shadow-1 | if clickable: shadow-2, lifts 2 px | ring if clickable | returns to rest | 60% opacity | Skeleton inside | coral border, message inside |
| **SourceCard** | The signature card: pastel source colour, icon, title, one line, state chip, round "+" button bottom right. Four in a row, 2×2 on tablet, stacked on mobile | "Not added": pastel, "+" | "+" rotates 90° and fills | ring on the whole card | pressed "+" | — | progress ring replaces "+", "Reading your resume…" | coral chip "Could not read", "Try again" |
| | Other states: **Counted** (tick, points earned), **Not counted** (reason in one line), **Replaced** | | | | | | | |
| **SourceChip** | Small pill naming a source next to a skill: coloured dot plus word. Never colour alone | filled dot = this source backs the skill | — | — | — | hollow dot = not backed | — | — |
| **Badge** | Status label; tones `neutral`, source tones, `gap`; also the streak and achievement badges with `earned` and `locked` | pill, 11 px mono | — | — | — | `locked`: outline only, lock icon | — | — |
| **Tabs** | Underline tabs for pages, pill tabs for audience switch; arrow-key navigation, `role="tablist"` | text `ink-soft` | text `ink` | ring | selected: `ink` text, 2 px underline or filled pill | 40% opacity, skipped by arrow keys | — | — |
| **Accordion** | FAQ, plan skill details; one open at a time is optional | question row, "+" at right | row background `paper-dim` | ring on the row | "+" turns to "−", panel opens 240 ms | — | — | — |
| **Stepper** | Numbered steps for onboarding and exam setup; horizontal on desktop, compact "Step 2 of 3" on mobile | number in a circle | — | ring on a completed step (it is a link back) | current: filled circle | future steps: outline, not clickable | — | step with an error shows a coral dot and the reason |
| **Modal / Drawer** | Modal for confirmations, drawer (right on desktop, bottom sheet on mobile) for the helper, filters and row details; focus is trapped and returns to the opener; Escape closes | shadow-3, scrim 40% | — | first focusable element | — | — | body shows Skeleton | error block with "Try again" |
| **DataTable** | Admin lists; sortable headers, sticky header, becomes a card list under 768 px (fixes B8); row actions in a "⋯" menu | rows separated by `line` | row background `paper-dim` | ring on the row's first control | sorted column shows an arrow and `aria-sort` | disabled rows 50% | 6 skeleton rows of the same height | EmptyState with "Try again" |
| **Input** | Text, password with show/hide, select, textarea, checkbox, file drop zone; label always visible above | border `line`, radius 16, 48 px tall | border `ink-soft` | ring, border `focus` | — | background `paper-dim`, text `ink-soft` | spinner at the right edge (async checks) | coral border, message below linked with `aria-describedby`, icon plus words |
| **Toast** | `success`, `info`, `error`; bottom centre on mobile, bottom right on desktop; success polite, error assertive | slides up 240 ms | pauses its timer | ring on "Dismiss" | — | — | — | error toasts stay until dismissed |
| **Skeleton** | Same shape and height as what replaces it | pulsing `line` at 60% | — | — | — | — | — | — |
| | With reduced motion the pulse is off and the block is static | | | | | | | |
| **EmptyState** | Title, one sentence, one action; optional small strand drawing | dashed border | — | ring on the action | — | — | — | error variant: coral icon, "Try again" |
| **ProgressRing** | Small ring, 24–64 px, for task and upload progress | track `line`, arc in the context colour | — | — | — | track only | indeterminate: arc rotates; with reduced motion, a static three-quarter arc plus the word "Loading" | arc coral |
| **ScoreGauge** | The SkillDNA score: a 270° arc split into four coloured segments, one per source, sized by points earned; number in the centre; tier underneath | segments drawn | hovering a segment raises it and shows its points | each segment focusable, read as "Resume: 18 of 30 points" | — | "No data yet": empty track and a prompt to add evidence | arc draws 0 to value in 800 ms; with reduced motion it appears complete | — |
| **Tooltip** | Short explanations on hover and focus; never the only place a fact lives | — | appears after 300 ms | appears immediately | — | — | — | — |
| **Chart theme** | One shared config for Recharts: axis text `ink-soft` at 12 px mono (fixes B6), grid `line` dashed, tooltip on `surface`, series coloured by source, every label shown or the chart scrolls (fixes B9), animation off with reduced motion, a text summary for screen readers | | | | | | Skeleton block of the chart's height | EmptyState |

New primitives live in `src/ui/`. Each gets a test for its states and a line in the architecture document's component table.

---

## 5. Wireframes

Desktop layout is drawn; the mobile rule is noted under each. `[ ]` is a button, `( )` a chip or pill, `▓` a colour block, `░` a pastel band, `█` the navy band.

### 5.1 Landing

```
┌────────────────────────────────────────────────────────────────────────────┐
│ ● SkillDNA.AI          How it works   Who it's for   FAQ      [ Sign in ]  │
├────────────────────────────────────────────────────────────────────────────┤
│                    RESUME · GITHUB · LINKEDIN · CERTIFICATES               │
│                  Your skills, verified, not just claimed.                  │
│                         (one word in serif italic)                         │
│        Upload what you have. We check each skill against a second          │
│                  source and show you what holds up.                        │
│                 [ Get my SkillDNA score ]   See how it works               │
│   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   │
│   ▓  violet block  ┌──────────────────────────────────┐  teal block    ▓   │
│   ▓                │  real screenshot of the report   │                ▓   │
│   ▓                │  (synthetic demo data, labelled) │   helix        ▓   │
│   ▓                └──────────────────────────────────┘                ▓   │
├░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░┤
│                  Four sources go in. One honest score comes out.           │
│ ┌──violet──────┐ ┌──teal────────┐ ┌──blue────────┐ ┌──amber───────┐        │
│ │ Resume       │ │ GitHub       │ │ LinkedIn     │ │ Certificates │        │
│ │ What you     │ │ What you     │ │ What others  │ │ What you     │        │
│ │ claim        │ │ built        │ │ can see      │ │ completed    │        │
│ │          (+) │ │          (+) │ │          (+) │ │          (+) │        │
│ └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
│   (+) opens the card in place: what we read, what we ignore, an example    │
├████████████████████████████████████████████████████████████████████████████┤
│  One source is a claim.                     ┌───────────────────────────┐  │
│  Two is evidence.                           │ interactive: tick sources │  │
│  Try it: add sources to "Python"            │ [x] Resume  [ ] GitHub    │  │
│  and watch the score change.                │ [ ] LinkedIn [ ] Cert     │  │
│                                             │ Python  ████░░░░  50/100  │  │
│                                             └───────────────────────────┘  │
├────────────────────────────────────────────────────────────────────────────┤
│  Who it's for     ( Students )  ( Job seekers )  ( Placement cells )       │
│  ┌──────────────────────────────┐  Three plain benefits for the chosen     │
│  │ screenshot for that audience │  audience, each tied to a real feature   │
│  └──────────────────────────────┘                                          │
├░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░┤
│  What you can do after the score:  path map preview · daily question ·     │
│  mock test · AI interview    (each a small card with its real screen)      │
├────────────────────────────────────────────────────────────────────────────┤
│  Questions        + How is the score worked out?                           │
│                   + What happens to my documents?                          │
│                   + Why was my certificate not counted?                    │
│                   + Is it free?                                            │
├▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓┤
│        Find out what your evidence says about you.   [ Start free ]        │
├────────────────────────────────────────────────────────────────────────────┤
│ SkillDNA AI · project credit · Privacy · How scoring works · GitHub        │
└────────────────────────────────────────────────────────────────────────────┘
```
Mobile: hero stacks, colour block sits under the buttons, source cards stack, audience tabs scroll, navigation moves into a menu.

### 5.2 Login / Register

```
┌──────────────────────────────────────┬─────────────────────────────────────┐
│ ● SkillDNA.AI                        │█████████████████████████████████████│
│                                      │█   strand illustration             █│
│  ( Sign in )  ( Create account )     │█                                   █│
│  Create your SkillDNA profile        │█   · Your documents stay private   █│
│  Name      [ Asha Example        ]   │█   · A skill counts only when a    █│
│  Email     [ you@gmail.com       ]   │█     second source agrees          █│
│  Password  [ ••••••••      show  ]   │█   · You can delete everything     █│
│   ✓ 8+ characters  ✓ a number  ✗ …   │█                                   █│
│  Confirm   [ ••••••••            ]   │█                                   █│
│  [ Create my profile ]               │█████████████████████████████████████│
│  Already have a profile? Sign in     │                                     │
└──────────────────────────────────────┴─────────────────────────────────────┘
```
Mobile: the navy panel becomes a short band above the form.

### 5.3 Onboarding (first sign-in only)

```
┌────────────────────────────────────────────────────────────────────────────┐
│  (1) Your role ───── (2) Add evidence ───── (3) Your first score           │
├────────────────────────────────────────────────────────────────────────────┤
│  Step 2 of 3 · Add evidence                                                │
│  Start with one. A second source is what turns claims into proof.          │
│  ┌─violet─────┐ ┌─teal───────┐ ┌─blue───────┐ ┌─amber──────┐               │
│  │ Resume     │ │ GitHub     │ │ LinkedIn   │ │ Certificate│               │
│  │ ✓ Counted  │ │ username   │ │ PDF or     │ │ PDF or     │               │
│  │ 7 skills   │ │ [______]   │ │ screenshot │ │ images     │               │
│  │            │ │        (+) │ │        (+) │ │        (+) │               │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘               │
│  [ Back ]                              Skip for now      [ See my score ]  │
└────────────────────────────────────────────────────────────────────────────┘
```
Step 1 is a role picker with search. Step 3 draws the gauge and names one next action. Skipping is always possible and never hides anything.

### 5.4 Dashboard

```
┌────────────────────────────────────────────────────────────────────────────┐
│ ● SkillDNA.AI   Dashboard  Plan  Daily  Practice  Profile            (M)   │
├────────────────────────────────────────────────────────────────────────────┤
│  Saturday 14 November                                                      │
│  Welcome back, Maya.                                                       │
│  ┌───────────────────────────────┐ ┌────────────────────────────────────┐  │
│  │        ╭───────╮              │ │ Your next step                     │  │
│  │       ╱ 49.2    ╲  Developing │ │ Add GitHub: 4 of your skills have  │  │
│  │       ╲  /100   ╱             │ │ only one source.      [ Add GitHub]│  │
│  │        ╰───────╯              │ │ Then: Phase 1 of your plan →       │  │
│  │  gauge in four source colours │ └────────────────────────────────────┘  │
│  │  18.0 + 0.0 + 19.4 + 11.8     │ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │  [ Open full report ]         │ │ 🔥 0 days│ │ Plan 0%  │ │ Mock 43  │  │
│  └───────────────────────────────┘ └──────────┘ └──────────┘ └──────────┘  │
│  Your evidence                                                             │
│  ┌─violet─────┐ ┌─teal───────┐ ┌─blue───────┐ ┌─amber──────┐               │
│  │ Resume     │ │ GitHub     │ │ LinkedIn   │ │ Certificates│              │
│  │ 18 / 30    │ │ Not added  │ │ 19.4 / 25  │ │ 11.8 / 15  │               │
│  │ ✓ Counted  │ │        (+) │ │ ✓ Counted  │ │ 2 counted  │               │
│  │            │ │            │ │            │ │ 1 not  (+) │               │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘               │
│  Documents · 4 belong to Maya Verma                          Verified ✓    │
│   someone_else.pdf   name read: ROHAN MEHTA          (Different name)      │
│   broken.pdf         could not be read               (Could not read)      │
│   … counted documents collapsed: "4 counted, show"                         │
└────────────────────────────────────────────────────────────────────────────┘
```
Mobile: gauge, next step, then tabs "Evidence · Documents · Practice" instead of one long column. Helper button sits bottom right above the safe area and never over a card's text.

### 5.5 Report (`/app/report`)

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Your SkillDNA report                       [ Share ]   [ Download PDF ]   │
│  49.2 / 100 · Developing · 9 skills · 5 strengths · 4 gaps                 │
├────────────────────────────────────────────────────────────────────────────┤
│  ( All )  ( Strengths )  ( Gaps )  ( One source only )        Sort: score  │
│  Skill          Strands                         Score                      │
│  Python         ●resume ●linkedin ●cert ○github ████████████░░  88         │
│  Docker         ●resume ●linkedin ●cert ○github ████████████░░  88         │
│  SQL            ●resume ●linkedin ○cert ○github █████████░░░░░  64         │
│  FastAPI        ●resume ○ ○ ○                   ███████░░░░░░░  50  gap    │
│  React          ●resume ○ ○ ○                   █████░░░░░░░░░  40  gap    │
│   └ open a row: the evidence lines and what would raise it                 │
├────────────────────────────────────────────────────────────────────────────┤
│  ┌ Evidence strand ────────────┐  ┌ What to do next ─────────────────────┐ │
│  │ helix: one rung per skill,  │  │ 1. FastAPI is at 50. Ship a small    │ │
│  │ coloured by its sources     │  │    project and link the repo.        │ │
│  └─────────────────────────────┘  │ 2. …                                 │ │
│                                   └──────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```
Mobile: each skill is a card with its chips under the name.

### 5.6 Roadmap path map

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Backend Engineer path            0 of 21 tasks · about 132 hours          │
│  ( Path )  ( List )                                                        │
│                                                                            │
│   PHASE 1 · Foundations                                                    │
│        ◉ Node.js ─────────╮          ◉ current   ● done                    │
│          0/3 · 30 h       │          ○ open      🔒 locked                 │
│                    ╭──────╯                                                │
│              ○ AWS                                                         │
│                0/3 · 25 h                                                  │
│                    ╰──────╮                                                │
│                     ◇ Phase 1 test                                         │
│   PHASE 2 · Build   ╭─────╯                                                │
│        🔒 CI/CD ────╯        "Pass the Phase 1 test to open this."         │
│        🔒 Redis                                                            │
│        🔒 FastAPI (you show 50/100)                                        │
│   PHASE 3 · Apply  …        PHASE 4 · Prove it  ◇ mock test  ◇ interview   │
│                                                                            │
│  ┌ drawer when a node is opened ─────────────────────────────────────────┐ │
│  │ Node.js · why it matters · 3 objectives · [ ] task [ ] task [ ] task  │ │
│  │ project · resources · how you will know you are ready                 │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```
The path is an SVG drawn with an isometric tilt, not 3D. Nodes are real buttons in reading order, so the keyboard walks the path. "List" is today's layout and stays as the accessible alternative. Mobile: the zigzag narrows to two columns.

### 5.7 Mock exam

```
Setup                                           During the exam (no motion)
┌───────────────────────────────────────────┐   ┌─────────────────────────────┐
│ (1) Format ── (2) Role ── (3) Agree       │   │ Q 4 of 20        ⏱ 00:41   │
│ ┌ Mock test ──────┐ ┌ AI interview ─────┐ │   │ ▓▓▓▓░░░░░░░░░░░░░░░░░░      │
│ │ 20 questions    │ │ spoken or typed   │ │   │ Which index type …?         │
│ │ 60 s each       │ │ 90 s per answer   │ │   │ ( ) B-tree                  │
│ └─────────────────┘ └───────────────────┘ │   │ ( ) Hash                    │
│ The rules (always visible on the right)   │   │ ( ) GiST                    │
│ [ Back ]                    [ Continue ]  │   │ camera ● on   violations 0/2│
└───────────────────────────────────────────┘   │                    [ Next ] │
                                                └─────────────────────────────┘
Result: gauge, per-skill bars, the list of recorded signals, [ Review plan ].
```

### 5.8 AI interview

```
┌────────────────────────────────────────────────────────────────────────────┐
│  AI interview · Backend Engineer            ● ● ◉ ○ ○   question 3 of 5    │
├───────────────────────────────────────────────┬────────────────────────────┤
│  Interviewer                                  │ ⏱ 01:12 for this answer    │
│  "You mentioned PostgreSQL. How would you     │ Integrity  0 signals       │
│   find a slow query?"                         │ Tips: say what you did,    │
│                                               │ then why.                  │
│  You                                          │                            │
│  ┌──────────────────────────────────────────┐ │                            │
│  │ type your answer, or  [ 🎙 Speak ]       │ │                            │
│  └──────────────────────────────────────────┘ │                            │
│  [ Send answer ]                              │                            │
│  Earlier turns, collapsed, with feedback                                   │
└───────────────────────────────────────────────┴────────────────────────────┘
Scorecard: gauge, points covered and missed per question, "rule-based" or
"AI-assisted" stated plainly.
```

### 5.9 Plan (list view and summary)

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Improve plan     Target role [ Backend Engineer ▾ ]   ( Gap plan )(Learn) │
│  49 / 100 · 7 gaps · about 132 hours          Task progress ▓░░░░░ 0 of 21 │
│  Strengths to lean on: (Python)(Docker)(SQL)                               │
│  + Node.js      Not shown yet     0/3 tasks · 30 h                         │
│  + AWS          Not shown yet     0/3 tasks · 25 h                         │
│  🔒 Phase 2     Finish Phase 1 and pass its test                           │
│  Plan history   one row per role per day                                   │
└────────────────────────────────────────────────────────────────────────────┘
```

### 5.10 Daily

```
┌────────────────────────────────────────────────────────────────────────────┐
│  One question a day                         Role: Backend Engineer         │
│  ┌ 🔥 Streak ─┐ ┌ Points ─┐ ┌ Today ───┐                                   │
│  │ 0 days     │ │ 0       │ │ Focus    │    "Start a streak today."        │
│  └────────────┘ └─────────┘ └──────────┘                                   │
│  14 Nov · REACT                                                            │
│  Name the React hook that keeps local state in a function component.       │
│  [ type a short answer                         ]      [ Submit answer ]    │
│  After answering: ✓ or ✗, the explanation, "+10 points", next question in  │
│  Last 30 days   ▢▢▢▢▢▢▢ ▢▢▢▢▢▢▢ ▢▢▢▢▢▢▢ ▢▢▢▢▢▢▢ ▢▢   (filled = answered)   │
│  Reminders  [ ] Email me in the evening on days I have not answered        │
└────────────────────────────────────────────────────────────────────────────┘
```

### 5.11 Profile

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Maya Verma · maya@…                       ( Overview )( History )(Settings)│
│  ┌ Score 49 ┐ ┌ Skills 9 ┐ ┌ Streak 0 ┐ ┌ Phases 0 ┐                       │
│  Roles that fit your evidence     Backend 38% · Data/ML 30% · Analyst 28%  │
│  Achievements  (✓ First evidence)(✓ Cross-checked)(🔒 Full picture)(🔒 …)   │
│  Settings: appearance · target role · assistant may use my progress ·      │
│            export my data · sign out                                       │
└────────────────────────────────────────────────────────────────────────────┘
```

### 5.12 Admin

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Platform overview                                                         │
│  ┌ Users 7 ┐ ┌ New 30d 7 ┐ ┌ Assessed 5 ┐ ┌ Avg 33 ┐  (second row: docs)   │
│  ┌ Daily sign-ups (line) ──────────────────────────────────────────────┐   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌ Score distribution (bars) ─────┐ ┌ Top skills (every label shown) ──┐   │
│  └────────────────────────────────┘ └──────────────────────────────────┘   │
│  ( Users )( Submissions )( Activity )        [ search ]  Sort ▾            │
│  Arjun Rao (you)   admin   active   14 Nov   —                             │
│  Dev Malik         user    disabled 14 Nov   0 docs                    ⋯   │
│      ⋯ menu: Enable · Make admin · Delete…                                 │
│  Page 1 of 1 · 7 total                              [ Previous ] [ Next ]  │
└────────────────────────────────────────────────────────────────────────────┘
```
Mobile: each row is a card: name, email, two badges, and the "⋯" menu.

### 5.13 JD Match (new feature; needs backend work, see questions)

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Match a job description                                                   │
│  ┌ Paste the job description ───────────┐  ┌ Your match ─────────────────┐ │
│  │                                      │  │   62% of the skills asked   │ │
│  │                                      │  │   for are in your evidence  │ │
│  └──────────────────────────────────────┘  └─────────────────────────────┘ │
│  [ Compare with my evidence ]                                              │
│  Asked for and verified   (Python ●●●)(Docker ●●●)(SQL ●●)                 │
│  Asked for, claimed once  (FastAPI ●)(PostgreSQL ●)                        │
│  Asked for, not shown     (AWS)(Kubernetes)      [ Add these to my plan ]  │
│  Not asked for            (React)(Git)                                     │
│  The job text is used for this comparison and is not stored.               │
└────────────────────────────────────────────────────────────────────────────┘
```

### 5.14 Public share page (new feature; needs backend work, see questions)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ ● SkillDNA.AI                                         [ Get your own ]     │
│  Maya V. · Backend Engineer · shared 14 Nov 2026                           │
│        ╭───────╮     Verified by 2+ sources   Python · Docker · SQL        │
│       ╱  49.2   ╲    Claimed, one source      FastAPI · PostgreSQL · React │
│       ╲  /100   ╱                                                          │
│        ╰───────╯     Sources used   ●resume ●linkedin ●certificates        │
│  What this page is: a summary the owner chose to share. It shows skill     │
│  names, scores and which kinds of source back them. It never shows the     │
│  documents, the email address, or anything the owner did not switch on.    │
│  How scoring works →                                                       │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Accessibility targets

- **Standard:** WCAG 2.2 level AA on every page.
- **Contrast:** 4.5:1 for text, 3:1 for large text, icons, borders of inputs and chart marks. Checked for both themes with an automated check in the test run for every token pair in section 2.
- **Colour is never the only signal.** Every source has a name and an icon next to its colour; every status has a word; charts have labels and a text summary.
- **Focus:** one ring everywhere: 2 px `--color-focus`, 2 px offset, on `:focus-visible`. It must be visible on the pastel cards and on the navy band. Focus is never removed.
- **Keyboard:** everything reachable and usable without a mouse. Tabs, the stepper, the accordion and menus follow the standard arrow-key patterns. Modals and drawers trap focus and return it. A "Skip to content" link is the first stop on every page. The path map is walked in order with Tab; the list view is always available.
- **Targets:** interactive targets at least 44 × 44 px on touch screens.
- **Reduced motion:** with `prefers-reduced-motion`, nothing moves, loops, pins or counts up, and everything is shown in its final state. The 3D hero is replaced by the static drawing. Button presses change state without travelling. This is tested: the landing counters and the pinned section must show their final content.
- **Forms:** visible labels, errors in words next to the field and announced, no placeholder-only fields, no time limits outside the exam (which states its limits before it starts).
- **Zoom and reflow:** usable at 200% zoom and at 320 px wide without sideways scrolling.
- **Language and names:** `lang` set, page titles unique per route, one `h1` per page, landmarks for header, nav, main and footer.
- **Automated check:** an axe run on each route in the browser tests; a route fails the run on any serious or critical finding.

---

## 7. Honesty rules

These apply to every screen, including marketing sections.

1. No invented numbers. No user counts, "trusted by", download counts, success rates or percentages unless the page computes them from real data and says where they come from.
2. No logos of companies, universities or products that have not agreed in writing. Source names (GitHub, LinkedIn) appear as words and our own icons, never as their logos, and never in a way that suggests a partnership.
3. No testimonials, quotes, reviews or star ratings, real or sample.
4. No fake people. Demo data is clearly fictional and labelled "Sample data" wherever it appears in a screenshot or a preview.
5. Screenshots on the landing page are real screens of the real app with sample data. No mock-ups of features that do not exist.
6. No urgency or scarcity: no countdowns, "only today", or "spots left".
7. Scores are explained where they are shown. Every score links to "How scoring works", and a skill backed by one source is always called a claim.
8. Limits are stated: what OCR cannot read, what the proctoring cannot see, when the interview is rule-based rather than AI-assisted.
9. If the product is free, the page says "free" and does not show a comparison table of plans that do not exist. A plans table is only built if there are real plans (see questions).
10. The public share page says what it is, who chose to share it, and what it leaves out.

---

## 8. Build order, risks and performance budget

### 8.1 Order

| Step | What | Depends on | Main risk | How it is contained |
|---|---|---|---|---|
| 0 | Fix the bugs that do not need the redesign: B4, B6, B10, B11, B12, B13, B19 | — | none | small changes, each with a test |
| 1 | Tokens: source palette, neutrals, radii, shadows, layers, motion. Old tokens aliased. Contrast test added. | 0 | a renamed token breaks a page | aliases for one release; screenshot comparison against `docs/design/before/` |
| 2 | Fonts self-hosted; Google `@import` removed; serif accent added | 1 | layout shift, larger first load | subset files, preload two, `size-adjust` fallbacks |
| 3 | Primitives: Button (pressable edge), Input, Tabs, Accordion, Stepper, Modal/Drawer, Tooltip, ProgressRing | 1 | accessibility regressions in hand-built widgets | standard keyboard patterns, a test per state |
| 4 | App shell: header with mobile menu (B1), helper button position (B2), skip link, date formatting in one place | 3 | navigation tests | existing header tests kept; new ones added |
| 5 | Signature pieces: SourceCard, SourceChip, ScoreGauge, chart theme | 3 | gauge maths drifting from the report | gauge reads the API's `source_scores`, no maths of its own |
| 6 | Dashboard and the separate Report page; onboarding | 4, 5 | dashboard is the most used page | behind the same route, shipped page by page |
| 7 | Plan path map, Daily, Profile | 5 | the path map on small screens | list view stays as the default under 480 px |
| 8 | Mock exam setup and results, AI interview | 3 | touching exam integrity code | visual changes only; no change to event handling; exam tests unchanged |
| 9 | Admin: DataTable, row menu, mobile cards (B8, B9) | 3, 5 | — | — |
| 10 | Landing rebuild (B3, B5, B20), login and register | 1–5 | scroll motion and the 3D hero | 3D is last and optional; the page is complete without it |
| 11 | Remove Framer Motion (B18); final performance and accessibility pass | all | a missed animation | search for imports; screenshot comparison |
| 12 | JD Match and the public share page | backend work | privacy and scope | separate plan for each, after your answers below |

Each step ends with the CLAUDE.md checks, a changelog entry and a local commit. API response shapes are not changed by steps 0–11.

### 8.2 Performance budget

Measured today (`npm run build`, gzip): app entry 76 kB, GSAP 45 kB, Framer Motion 41 kB, CSS 9 kB, landing page code 5 kB, charts 102 kB (loaded only on pages with charts). So a first visit to the landing page downloads about 176 kB of JavaScript and CSS, plus fonts from Google.

| Item | Budget (gzip) | Notes |
|---|---|---|
| First load of the landing page: JS + CSS | ≤ 170 kB | reached by removing Framer Motion (−41 kB), which leaves room for the new sections |
| Any signed-in route, its own code | ≤ 45 kB | today's largest is the mock exam at 11 kB |
| Charts chunk | ≤ 105 kB, only on routes with charts | unchanged; never on the landing page |
| 3D chunk (three.js + React Three Fiber) | ≤ 180 kB, lazy | loaded only on the landing page, only after the page is interactive, and only when motion is allowed, WebGL works, the screen is at least 768 px wide and data-saver is off. Otherwise the SVG helix is shown. No helper libraries beyond the two packages. |
| Fonts | ≤ 150 kB in total, at most two files preloaded | four families, Latin subsets, variable where available |
| Images | hero screenshot ≤ 120 kB, AVIF or WebP with dimensions set | no layout shift |
| Largest contentful paint (mid-range phone, 4G) | ≤ 2.5 s | landing and dashboard |
| Layout shift | ≤ 0.05 | fonts and images sized in advance |
| Interaction delay | ≤ 200 ms | no long tasks from animation set-up |
| Scroll | 60 frames per second on the landing page | transforms and opacity only |

The build fails if the landing-page budget or the 3D chunk budget is exceeded.

**Library notes.** React Three Fiber version 9 is the line that pairs with React 19, which this project uses; three.js would be a new dependency and is not installed today. GSAP's `matchMedia()` is the documented way to branch on reduced motion and on screen width, and its React hook handles clean-up. Tailwind 4 reads tokens from `@theme`, as the project already does. Recharts 3 is already installed. Context7 was not available in this session, so these points come from the official documentation pages found by web search and from the installed package versions (React 19.2, GSAP 3.15, Recharts 3.10, Tailwind 4.3). I did not confirm GSAP's current licence terms; that is worth one look before the landing work.

Sources: [React Three Fiber installation](https://r3f.docs.pmnd.rs/getting-started/installation), [React Three Fiber v9 migration guide](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide), [gsap.matchMedia()](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()).

---

## 9. Decisions

Taken on 2026-11-14 ("use your recommendations"). The original questions are kept below for the record.

| # | Question | Decision |
|---|---|---|
| 1 | Primary action colour | Teal. The button face is the deeper `#0A7065` so its white label passes AA. |
| 2 | Serif accent | Instrument Serif Italic. |
| 3 | 3D hero | Not built until the landing page is complete without it; added last, if at all. |
| 4 | Plans table | Left out. There is no paid plan. |
| 5 | Audience tabs | Students, Job seekers, Placement cells (my assumption; change it if wrong). |
| 6 | JD Match and public share page | Not in this round. Each gets its own short plan before any code (build step 12). |
| 7 | Report as its own page | Yes, `/app/report`. |
| 8 | Navigation label | "Mock test" becomes "Practice". |
| 9 | Screenshots | Kept out of git (`docs/design/before/` is in `.gitignore`). I gave no recommendation on this one; 16 MB of images in someone else's repository seemed the wrong default. Say so if you want them committed. |
| 10 | Step 0 first | Done. |

### The questions as asked

1. **Primary action colour.** I propose teal: it already means "verified", and in your palette it is also GitHub, the source that proves things. The alternative is LinkedIn blue for a calmer, more institutional feel, with teal kept for "verified" only.
2. **Serif accent.** Instrument Serif Italic is my pick (one small file, open licence). Fraunces Italic is the alternative if you want something warmer.
3. **3D hero.** Do you want the React Three Fiber helix at all? It costs up to 180 kB for one decoration, and the SVG helix already works. I would build the page without it and add it last.
4. **Plans table.** The reference has a Free vs Premium table. SkillDNA has no paid plan. Should that section be left out (my recommendation, see honesty rule 9), or is a paid plan coming?
5. **Audience tabs.** I assumed Students, Job seekers and Placement cells. Are those the right three?
6. **JD Match and the public share page.** Both need new backend endpoints and decisions about privacy (what a shared page shows, how a link is switched off, whether job text is stored). Should I write a separate short plan for each, or leave them out of this round?
7. **Report as its own page.** Moving the report from the dashboard to `/app/report` changes navigation. Agreed?
8. **Navigation label.** "Mock test" covers both the test and the AI interview. I propose renaming the link to "Practice".
9. **The screenshots.** `docs/design/before/` is 16 MB of PNG files. Commit them to the repository, or keep them out of git?
10. **Step 0.** May I fix the small bugs in step 0 before the redesign starts, as its own commit?
