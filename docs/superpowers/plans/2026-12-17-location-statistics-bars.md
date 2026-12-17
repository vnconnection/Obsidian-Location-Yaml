# Location Statistics Bars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the donut chart in the location statistics modal with a compact single-line horizontal bar list.

**Architecture:** Pure render rewrite inside `LocationStatisticsModal`; `LocationStore.getUsageStatistics()` and the `LocationUsageStatistic` type are unchanged. Styling moves from inline JS to `.location-statistics-*` classes in `src/styles.css`.

**Tech Stack:** TypeScript, Obsidian plugin API (`Modal`), vitest with the repo's `obsidian.ts` MockElement mock, esbuild production build.

**Spec:** `docs/superpowers/specs/2026-12-17-location-statistics-bars-design.md`

## Global Constraints

- Node 22, `corepack pnpm` for all package scripts (see `agents.md` "Required checks").
- No new dependencies; tests run against the repo `obsidian.ts` MockElement mock (no real DOM, no CSS in tests).
- `LocationUsageStatistic` shape and `LocationStore` are not modified.
- Generated root `main.js` / `styles.css` are release code; the production build must be run and inspected.
- Do not push, tag, or publish. Release preparation is the last task and stops before any external action.
- All user-visible copy stays in English, matching existing modal strings.

## Class-name and DOM contract (Task 1 produces, Tasks 2–3 rely on)

```
p.location-statistics-summary            "55 location assignments across 10 locations"
ul.location-statistics-list
  li.location-statistics-row             (+ .location-statistics-row--other for the Other row)
    span.location-statistics-swatch      color dot, background: var(--location-statistics-color)
    span.location-statistics-label       text label, title attribute = full label
    div.location-statistics-track
      div.location-statistics-bar        style attribute "width: <pct>%", background: var(--location-statistics-color)
    span.location-statistics-count       "10 (18.2%)"
```

Row custom property `--location-statistics-color` is set on `.location-statistics-row` (swatch and bar read it). `DONUT_COLORS` palette is kept; "Other" uses `var(--text-muted)`. Segments are sorted by count descending after grouping (stable sort; `Other` appended last before sorting so ties keep it after equal entries). Bar width percent = `count / maxVisibleCount * 100`, where `maxVisibleCount` is the largest count among visible entries (top-8 plus the Other aggregate), rounded to one decimal.

## Review Focus

- A dataset of exactly 1 location: pluralization ("1 location assignment", "1 location"), full-width bar, no Other row.
- Exactly 8 locations: no Other row and no "Other (N locations)" string (pinned by `renders no Other row for at most eight locations` in Task 1).
- More than 8 locations: Other aggregate must appear at its value-sorted position, not necessarily last.
- Very long labels: CSS truncation plus `title` tooltip; label text must never be dropped from the DOM.
- All-equal counts: every bar renders at 100% and no division by zero occurs when the max equals any count.
- Theme safety: swatch/bar colors resolve through `--location-statistics-color` set per row, never hardcoded row colors in CSS.

---

### Task 1: Rewrite the modal render and its tests

**Files:**
- Modify: `src/ui/LocationStatisticsModal.ts`
- Test: `src/ui/LocationStatisticsModal.test.ts`

**Interfaces:**
- Consumes: `LocationUsageStatistic[]` from the constructor (unchanged); `formatPercentage(count, total)` and `formatAssignmentUnit(total)` helpers (keep).
- Produces: the DOM/class contract above; new helper `formatLocationUnit(total: number): string` returning `"1 location"` / `"N locations"`; removed: `selectedSegmentKey` state, `selectSegment`, `createArcPath`, `pointOnCircle`, `getChartSegments`, `renderChart`, reset button.

- [ ] **Step 1: Replace tests in `src/ui/LocationStatisticsModal.test.ts`** with this set (reuse existing helpers; add an `allByClass(element, className): MockElement[]` sibling of `findByClass`; drop `findButtonMatch`/`findButton`, `is-selected` tests, SVG-label test, and the "does not render the table" test):

  - `renders a summary line with the total and location count` — `buildStatistics(10)` → `getText(modal.contentEl)` contains `55 location assignments across 10 locations`.
  - `renders one row per visible entry with count and percentage` — `buildStatistics(10)` → `allByClass(contentEl, 'location-statistics-row').length === 9` (top 8 + Other); first row text contains `Location 01` and `10 (18.2%)`.
  - `labels the Other row with the grouped location count` — text contains `Other (2 locations)`; the row has class `location-statistics-row--other`.
  - `scales bars against the largest visible entry` — first row's `.location-statistics-bar` style attribute contains `width: 100%`; the Other row's bar (count 3 of max 10) contains `width: 30%`.
  - `sorts Other by its aggregated value` — statistics in the given (unsorted) order `[{L1,50},{L2,1},{L3,1},{L4,1},{L5,1},{L6,1},{L7,1},{L8,1},{L9,20},{L10,20}]` → top-8 by count are 50,20,20,1×5 and Other = 1+1 = 2, so the row label order starts `Location 01, Location 09, Location 10, Other` and the Other row precedes every count-1 row.
  - `renders no Other row for at most eight locations` — `buildStatistics(8)` → 8 rows and `getText(modal.contentEl)` does not contain `Other`.
  - `keeps the label tooltip on the full label` — a row's `.location-statistics-label` has a `title` attribute equal to the full label string.
  - `renders an empty state without location usage` — unchanged.
  - `renders a single location without plural s` — one entry `{label: 'Home', count: 1}` → text contains `1 location assignment across 1 location` and `Home (100%)`.

- [ ] **Step 2: Verify tests fail for the new expectations**

Run: `corepack pnpm run test -- src/ui/LocationStatisticsModal.test.ts`
Expected: FAIL (old render does not emit the new classes/summary).

- [ ] **Step 3: Rewrite `LocationStatisticsModal.ts`** to the contract above: `onOpen` sets title `Location statistics` and the `.location-statistics-modal` class as today; `render()` keeps the empty-state branch, then appends the summary paragraph and the row list. No selection state, no SVG, no buttons. Each row is a `li` with `--location-statistics-color` set via the row's `style` attribute; label span carries `title`; bar carries the width style; count span reads `count (percentage)` with a non-breaking space between as today.

- [ ] **Step 4: Verify**

Run: `corepack pnpm run test -- src/ui/LocationStatisticsModal.test.ts`
Expected: PASS, all 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/ui/LocationStatisticsModal.ts src/ui/LocationStatisticsModal.test.ts
git commit -m "feat: render location statistics as a ranked bar list"
```

### Task 2: Replace the modal styles

**Files:**
- Modify: `src/styles.css` (lines ~94–236: keep `.location-statistics-modal-shell` and `.location-statistics-empty`, remove `.location-statistics-chart-section`, `.location-statistics-donut*`, `.location-statistics-legend*`, `.location-statistics-reset`, and the 600px media query)

**Interfaces:**
- Consumes: class-name contract from Task 1.
- Produces: the same classes as visual rules only; no TS changes.

- [ ] **Step 1: Write the new rules** — `.location-statistics-summary` (muted, small); `.location-statistics-list` (flex column, no bullets, dividers between rows via `border-top` on `+ .location-statistics-row`); `.location-statistics-row` as a three-column grid `minmax(0, 1.2fr) minmax(0, 1fr) auto` with `--location-statistics-color` fallback `var(--text-accent)`; `.location-statistics-row--other .location-statistics-label` muted; `.location-statistics-swatch` 0.65rem dot using the row color; `.location-statistics-label` single-line ellipsis truncation; `.location-statistics-track` ~0.9rem high rounded track using `color-mix(in srgb, var(--location-statistics-color) 10%, transparent)`; `.location-statistics-bar` full-height rounded fill in the row color; `.location-statistics-count` pill using `color-mix(in srgb, var(--text-accent) 12%, transparent)` and `var(--text-accent)`, `font-variant-numeric: tabular-nums`. All colors via theme variables only.

- [ ] **Step 2: Verify with the production build**

Run: `corepack pnpm run build`
Expected: exit 0; `grep -c "location-statistics-row" styles.css` ≥ 1 and `grep -c "donut" styles.css` returns 0 matches in the root `styles.css` (old rules are gone from the generated copy).

- [ ] **Step 3: Commit**

```bash
git add src/styles.css styles.css
git commit -m "style: bar-list styles for the location statistics modal"
```

### Task 3: Documentation and full quality gates

**Files:**
- Modify: `README.md` (statistics section, ~line 91), `docs/PLUGIN_DEVELOPMENT.md` (modal description)

**Interfaces:**
- Consumes: final DOM contract; Produces: docs matching shipped behavior.

- [ ] **Step 1: Update the copy** — describe the modal as a ranked bar list: summary line with total assignments and location count, one bar row per location (top 8 plus "Other (N locations)"), truncation with tooltip. Remove donut/segment-click/reset wording wherever it appears.

- [ ] **Step 2: Run the complete gates**

Run: `corepack pnpm install --frozen-lockfile && corepack pnpm run typecheck && corepack pnpm run test && corepack pnpm run lint && corepack pnpm run build`
Expected: all pass; root `main.js` and `styles.css` non-empty and containing the new classes.

- [ ] **Step 3: Commit**

```bash
git add README.md docs/PLUGIN_DEVELOPMENT.md
git commit -m "docs: describe the bar-list statistics modal"
```

### Task 4: Release preparation (no publication)

**Files:**
- Modify: `package.json`, `manifest.json`, `versions.json` (via repo tooling), create `docs/releases/0.4.0.md`

**Interfaces:**
- Consumes: everything above; Produces: a validated 0.4.0 candidate. No tags, no pushes.

- [ ] **Step 1: Prepare the minor release** — read `docs/RELEASE.md` first, then run `corepack pnpm run release:minor`; if the tooling deviates from that document, follow the document and note the deviation in the report.

- [ ] **Step 2: Add release notes** — create `docs/releases/0.4.0.md` per `docs/RELEASE.md` format with the user-visible change: "Statistics modal now shows a ranked horizontal bar list instead of a donut chart."

- [ ] **Step 3: Validate**

Run: `corepack pnpm run release:validate -- 0.4.0`
Expected: PASS; package/manifest/version metadata agree.

- [ ] **Step 4: Commit**

```bash
git add package.json manifest.json versions.json docs/releases/0.4.0.md
git commit -m "chore: release 0.4.0"
```

Stop here. Tagging, pushing, and GitHub Release publication require explicit user authorization.