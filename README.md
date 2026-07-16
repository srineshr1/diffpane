# Diffpane

Line-level text diff with word highlights. Vanilla HTML/CSS/JS — no build step.

## Open

```bash
# from this directory
xdg-open index.html
# or serve locally if you prefer
python3 -m http.server 8765
# then open http://localhost:8765
```

Double-click `index.html` in a file manager also works.

## Use

1. Paste text into **A** (left) and **B** (right).
2. Diff updates live (debounced ~200ms).
3. Toggle **Split** / **Unified** in the toolbar.
4. **Load sample** — demo snippets. **Swap** — exchange A/B. **Clear** — empty both.

Stats show lines added / removed / unchanged.

## Files

| File         | Role              |
|-------------|-------------------|
| `index.html` | Structure        |
| `styles.css` | IDE chrome theme |
| `app.js`     | LCS diff + UI    |
