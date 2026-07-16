# Agent Brief: Diffpane

Build a complete text diff tool in this directory only.

## Deliverables (exact files)

- `index.html`
- `styles.css`
- `app.js`
- `README.md` (how to open; no marketing hype)

## Features (all required)

1. Two inputs: Left (A) and Right (B) — textareas
2. Toggle: **split** view vs **unified** view
3. Line-level diff (LCS or equivalent on lines)
4. Word-level highlight inside changed lines (nice-to-have but implement)
5. Stats: lines added / removed / unchanged
6. Buttons: Swap, Clear, Load sample
7. Debounced live update on input (~150–300ms)

## Design (anti-slop — non-negotiable)

**Look:** dense IDE / editor chrome. Near-black workspace, monospace everywhere, line-number gutters. Added/removed backgrounds desaturated (muted green/red), not neon cyberpunk.

**Fonts:** `IBM Plex Mono` or `JetBrains Mono` or `ui-monospace` stack only — consistent mono tool feel.

**Forbidden:** purple gradients, glass cards, marketing hero, pastel UI, emoji chrome.

**Required:** full-height tool layout; focus styles; works as a real utility immediately.

## Tech

- Vanilla HTML/CSS/JS only. No build step, no frameworks, no npm.
- Keep diff on lines; debounce to avoid freezes on large paste.

## Self-check before done

- [ ] Identical A/B → 0 added, 0 removed
- [ ] A=`a\nb\nc`, B=`a\nx\nc` → remove b, add x
- [ ] Swap exchanges panes
- [ ] Sample loads useful demo text
- [ ] Dark dense editor aesthetic, not SaaS landing
