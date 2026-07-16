/**
 * Diffpane — line-level LCS diff with word-level highlights.
 * Vanilla JS, no dependencies.
 */

(function () {
  "use strict";

  const DEBOUNCE_MS = 200;

  const SAMPLE_A = [
    "function greet(name) {",
    "  // simple greeting",
    "  const msg = 'Hello, ' + name;",
    "  console.log(msg);",
    "  return msg;",
    "}",
    "",
    "greet('world');",
    "greet('diffpane');",
  ].join("\n");

  const SAMPLE_B = [
    "function greet(name, excited) {",
    "  // greeting with optional emphasis",
    "  const punct = excited ? '!' : '.';",
    "  const msg = `Hello, ${name}${punct}`;",
    "  console.log(msg);",
    "  return msg;",
    "}",
    "",
    "greet('world', true);",
    "greet('diffpane', false);",
    "greet('reader', true);",
  ].join("\n");

  // ── DOM ──────────────────────────────────────────────

  const elA = document.getElementById("input-a");
  const elB = document.getElementById("input-b");
  const elOut = document.getElementById("diff-output");
  const elMetaA = document.getElementById("meta-a");
  const elMetaB = document.getElementById("meta-b");
  const elMetaDiff = document.getElementById("meta-diff");
  const elAdded = document.getElementById("stat-added");
  const elRemoved = document.getElementById("stat-removed");
  const elUnchanged = document.getElementById("stat-unchanged");
  const btnSplit = document.getElementById("btn-split");
  const btnUnified = document.getElementById("btn-unified");
  const btnSwap = document.getElementById("btn-swap");
  const btnClear = document.getElementById("btn-clear");
  const btnSample = document.getElementById("btn-sample");

  let viewMode = "split"; // "split" | "unified"
  let debounceTimer = null;

  // ── Utils ────────────────────────────────────────────

  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function splitLines(text) {
    if (text === "") return [];
    // Preserve trailing empty line semantics: "a\n" → ["a", ""]
    return text.split("\n");
  }

  function lineCountLabel(n) {
    return n === 1 ? "1 line" : n + " lines";
  }

  // ── LCS line diff ────────────────────────────────────

  /**
   * Compute LCS-based line ops between two string arrays.
   * Returns array of { type: "equal"|"add"|"remove", aIndex?, bIndex?, line }
   * For equal: both indices; for remove: aIndex; for add: bIndex.
   */
  function diffLines(aLines, bLines) {
    const n = aLines.length;
    const m = bLines.length;

    // dp[i][j] = LCS length of a[i..] and b[j..] — use 1-based rolling for memory
    // Full table is fine for typical paste sizes; cap pathological cases via early structure.
    const dp = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      dp[i] = new Uint32Array(m + 1);
    }

    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (aLines[i] === bLines[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aLines[i] === bLines[j]) {
        ops.push({ type: "equal", aIndex: i, bIndex: j, line: aLines[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: "remove", aIndex: i, line: aLines[i] });
        i++;
      } else {
        ops.push({ type: "add", bIndex: j, line: bLines[j] });
        j++;
      }
    }
    while (i < n) {
      ops.push({ type: "remove", aIndex: i, line: aLines[i] });
      i++;
    }
    while (j < m) {
      ops.push({ type: "add", bIndex: j, line: bLines[j] });
      j++;
    }
    return ops;
  }

  // ── Word-level LCS inside a changed pair ─────────────

  function tokenizeWords(line) {
    // Split into words and separators, keeping both
    const tokens = [];
    const re = /(\s+|[^\s]+)/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      tokens.push(m[0]);
    }
    return tokens;
  }

  function diffTokens(aTokens, bTokens) {
    const n = aTokens.length;
    const m = bTokens.length;
    const dp = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      dp[i] = new Uint32Array(m + 1);
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (aTokens[i] === bTokens[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }
    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aTokens[i] === bTokens[j]) {
        ops.push({ type: "equal", text: aTokens[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: "remove", text: aTokens[i] });
        i++;
      } else {
        ops.push({ type: "add", text: bTokens[j] });
        j++;
      }
    }
    while (i < n) {
      ops.push({ type: "remove", text: aTokens[i] });
      i++;
    }
    while (j < m) {
      ops.push({ type: "add", text: bTokens[j] });
      j++;
    }
    return ops;
  }

  function renderWordDiff(oldLine, newLine, side) {
    // side: "old" shows removals+equal; "new" shows additions+equal; "both" for unified remove/add rows
    const ops = diffTokens(tokenizeWords(oldLine), tokenizeWords(newLine));
    let html = "";
    for (const op of ops) {
      const t = escapeHtml(op.text);
      if (op.type === "equal") {
        html += t;
      } else if (op.type === "remove" && (side === "old" || side === "remove")) {
        html += '<span class="word-del">' + t + "</span>";
      } else if (op.type === "add" && (side === "new" || side === "add")) {
        html += '<span class="word-add">' + t + "</span>";
      }
    }
    return html;
  }

  function highlightSingle(line, cls) {
    // Whole-line word mark when unpaired add/remove (no counterpart)
    return '<span class="' + cls + '">' + escapeHtml(line) + "</span>";
  }

  // ── Pair remove/add for word highlights ──────────────

  /**
   * Walk ops and pair consecutive remove+add blocks for word-level highlight.
   * Returns enriched rows for rendering.
   */
  function enrichOps(ops) {
    const rows = [];
    let i = 0;
    while (i < ops.length) {
      const op = ops[i];
      if (op.type === "equal") {
        rows.push({ kind: "equal", aIndex: op.aIndex, bIndex: op.bIndex, line: op.line });
        i++;
        continue;
      }

      // Collect a run of removes followed by a run of adds (or vice versa) as a change block
      const removes = [];
      const adds = [];
      while (i < ops.length && ops[i].type === "remove") {
        removes.push(ops[i]);
        i++;
      }
      while (i < ops.length && ops[i].type === "add") {
        adds.push(ops[i]);
        i++;
      }

      // If we only got adds (no leading removes), that's fine
      // If removes came after adds in original ops, the LCS path emits removes before adds
      // when preferring remove on ties — so order is remove* then add*.

      const pairCount = Math.min(removes.length, adds.length);
      for (let k = 0; k < pairCount; k++) {
        rows.push({
          kind: "change",
          remove: removes[k],
          add: adds[k],
        });
      }
      for (let k = pairCount; k < removes.length; k++) {
        rows.push({ kind: "remove", op: removes[k] });
      }
      for (let k = pairCount; k < adds.length; k++) {
        rows.push({ kind: "add", op: adds[k] });
      }
    }
    return rows;
  }

  // ── Stats ────────────────────────────────────────────

  function computeStats(ops) {
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const op of ops) {
      if (op.type === "add") added++;
      else if (op.type === "remove") removed++;
      else unchanged++;
    }
    return { added, removed, unchanged };
  }

  // ── Render ───────────────────────────────────────────

  function gutterNum(n) {
    return n == null ? "" : String(n + 1);
  }

  function renderUnified(rows) {
    if (rows.length === 0) {
      return '<div class="diff-empty">Both sides empty.</div>';
    }

    let html = '<div class="unified-diff">';
    for (const row of rows) {
      if (row.kind === "equal") {
        html +=
          '<div class="diff-row row-unchanged">' +
          '<span class="gutter">' +
          gutterNum(row.aIndex) +
          "</span>" +
          '<span class="gutter">' +
          gutterNum(row.bIndex) +
          "</span>" +
          '<span class="sign"> </span>' +
          '<span class="code">' +
          escapeHtml(row.line) +
          "</span></div>";
      } else if (row.kind === "change") {
        const oldHtml = renderWordDiff(row.remove.line, row.add.line, "remove");
        const newHtml = renderWordDiff(row.remove.line, row.add.line, "add");
        html +=
          '<div class="diff-row row-removed">' +
          '<span class="gutter">' +
          gutterNum(row.remove.aIndex) +
          "</span>" +
          '<span class="gutter"></span>' +
          '<span class="sign">−</span>' +
          '<span class="code">' +
          oldHtml +
          "</span></div>";
        html +=
          '<div class="diff-row row-added">' +
          '<span class="gutter"></span>' +
          '<span class="gutter">' +
          gutterNum(row.add.bIndex) +
          "</span>" +
          '<span class="sign">+</span>' +
          '<span class="code">' +
          newHtml +
          "</span></div>";
      } else if (row.kind === "remove") {
        html +=
          '<div class="diff-row row-removed">' +
          '<span class="gutter">' +
          gutterNum(row.op.aIndex) +
          "</span>" +
          '<span class="gutter"></span>' +
          '<span class="sign">−</span>' +
          '<span class="code">' +
          highlightSingle(row.op.line, "word-del") +
          "</span></div>";
      } else if (row.kind === "add") {
        html +=
          '<div class="diff-row row-added">' +
          '<span class="gutter"></span>' +
          '<span class="gutter">' +
          gutterNum(row.op.bIndex) +
          "</span>" +
          '<span class="sign">+</span>' +
          '<span class="code">' +
          highlightSingle(row.op.line, "word-add") +
          "</span></div>";
      }
    }
    html += "</div>";
    return html;
  }

  function renderSplit(rows) {
    if (rows.length === 0) {
      return '<div class="diff-empty">Both sides empty.</div>';
    }

    let left = "";
    let right = "";

    for (const row of rows) {
      if (row.kind === "equal") {
        const code = escapeHtml(row.line);
        left +=
          '<div class="split-row row-unchanged">' +
          '<span class="gutter">' +
          gutterNum(row.aIndex) +
          "</span>" +
          '<span class="sign"> </span>' +
          '<span class="code">' +
          code +
          "</span></div>";
        right +=
          '<div class="split-row row-unchanged">' +
          '<span class="gutter">' +
          gutterNum(row.bIndex) +
          "</span>" +
          '<span class="sign"> </span>' +
          '<span class="code">' +
          code +
          "</span></div>";
      } else if (row.kind === "change") {
        const oldHtml = renderWordDiff(row.remove.line, row.add.line, "old");
        const newHtml = renderWordDiff(row.remove.line, row.add.line, "new");
        left +=
          '<div class="split-row row-removed">' +
          '<span class="gutter">' +
          gutterNum(row.remove.aIndex) +
          "</span>" +
          '<span class="sign">−</span>' +
          '<span class="code">' +
          oldHtml +
          "</span></div>";
        right +=
          '<div class="split-row row-added">' +
          '<span class="gutter">' +
          gutterNum(row.add.bIndex) +
          "</span>" +
          '<span class="sign">+</span>' +
          '<span class="code">' +
          newHtml +
          "</span></div>";
      } else if (row.kind === "remove") {
        left +=
          '<div class="split-row row-removed">' +
          '<span class="gutter">' +
          gutterNum(row.op.aIndex) +
          "</span>" +
          '<span class="sign">−</span>' +
          '<span class="code">' +
          highlightSingle(row.op.line, "word-del") +
          "</span></div>";
        right +=
          '<div class="split-row empty-pair">' +
          '<span class="gutter"></span>' +
          '<span class="sign"> </span>' +
          '<span class="code"> </span></div>';
      } else if (row.kind === "add") {
        left +=
          '<div class="split-row empty-pair">' +
          '<span class="gutter"></span>' +
          '<span class="sign"> </span>' +
          '<span class="code"> </span></div>';
        right +=
          '<div class="split-row row-added">' +
          '<span class="gutter">' +
          gutterNum(row.op.bIndex) +
          "</span>" +
          '<span class="sign">+</span>' +
          '<span class="code">' +
          highlightSingle(row.op.line, "word-add") +
          "</span></div>";
      }
    }

    return (
      '<div class="split-diff">' +
      '<div class="split-side split-left">' +
      left +
      "</div>" +
      '<div class="split-side split-right">' +
      right +
      "</div></div>"
    );
  }

  // ── Update pipeline ──────────────────────────────────

  function updateDiff() {
    const textA = elA.value;
    const textB = elB.value;
    const aLines = splitLines(textA);
    const bLines = splitLines(textB);

    // Empty both sides: treat as 0 lines for display
    const aCount = textA === "" ? 0 : aLines.length;
    const bCount = textB === "" ? 0 : bLines.length;
    elMetaA.textContent = lineCountLabel(aCount);
    elMetaB.textContent = lineCountLabel(bCount);

    const ops = diffLines(aLines, bLines);
    const stats = computeStats(ops);
    elAdded.textContent = String(stats.added);
    elRemoved.textContent = String(stats.removed);
    elUnchanged.textContent = String(stats.unchanged);

    const rows = enrichOps(ops);
    elOut.innerHTML = viewMode === "split" ? renderSplit(rows) : renderUnified(rows);

    const total = stats.added + stats.removed;
    elMetaDiff.textContent =
      total === 0 ? (aCount === 0 && bCount === 0 ? "ready" : "identical") : total + " change" + (total === 1 ? "" : "s");
  }

  function scheduleUpdate() {
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      debounceTimer = null;
      updateDiff();
    }, DEBOUNCE_MS);
  }

  function setViewMode(mode) {
    viewMode = mode;
    const isSplit = mode === "split";
    btnSplit.classList.toggle("active", isSplit);
    btnUnified.classList.toggle("active", !isSplit);
    btnSplit.setAttribute("aria-pressed", isSplit ? "true" : "false");
    btnUnified.setAttribute("aria-pressed", isSplit ? "false" : "true");
    updateDiff();
  }

  // ── Actions ──────────────────────────────────────────

  function swap() {
    const tmp = elA.value;
    elA.value = elB.value;
    elB.value = tmp;
    updateDiff();
  }

  function clearAll() {
    elA.value = "";
    elB.value = "";
    updateDiff();
  }

  function loadSample() {
    elA.value = SAMPLE_A;
    elB.value = SAMPLE_B;
    updateDiff();
  }

  // ── Events ───────────────────────────────────────────

  elA.addEventListener("input", scheduleUpdate);
  elB.addEventListener("input", scheduleUpdate);

  btnSplit.addEventListener("click", function () {
    setViewMode("split");
  });
  btnUnified.addEventListener("click", function () {
    setViewMode("unified");
  });
  btnSwap.addEventListener("click", swap);
  btnClear.addEventListener("click", clearAll);
  btnSample.addEventListener("click", loadSample);

  // Keyboard: Tab inserts tab in textareas
  function onEditorKeydown(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.target;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      el.value = el.value.slice(0, start) + "\t" + el.value.slice(end);
      el.selectionStart = el.selectionEnd = start + 1;
      scheduleUpdate();
    }
  }
  elA.addEventListener("keydown", onEditorKeydown);
  elB.addEventListener("keydown", onEditorKeydown);

  // Initial state
  updateDiff();
})();
