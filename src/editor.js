import sceneSrc from './scene.js?raw';
import leavesSrc from './leaves.js?raw';
import petalsSrc from './petals.js?raw';
import particlesSrc from './particles.js?raw';
import petalFragSrc from './shaders/petal.frag?raw';
import flowerSrc from './flower.js?raw';
import butterflySrc from './butterfly.js?raw';

const SOURCE_PARTS = [
  { id: 'scene', source: sceneSrc },
  { id: 'leaves', source: leavesSrc },
  { id: 'petals', source: petalsSrc },
  { id: 'particles', source: particlesSrc },
  { id: 'shader', source: petalFragSrc },
  { id: 'flower', source: flowerSrc },
  { id: 'butterfly', source: butterflySrc },
];

const SOURCE_OFFSETS = new Map();
let mergedLineOffset = 0;
for (const part of SOURCE_PARTS) {
  SOURCE_OFFSETS.set(part.id, mergedLineOffset);
  mergedLineOffset += part.source.replace(/\r\n/g, '\n').trimEnd().split('\n').length + 1;
}

const MERGED_SOURCE = SOURCE_PARTS.map((part) => part.source.replace(/\r\n/g, '\n').trimEnd()).join('\n\n');
const RAW_LINES = MERGED_SOURCE.split('\n');
const toMergedLine = (sourceId, line) => SOURCE_OFFSETS.get(sourceId) + line;
const VISIBLE_ROWS = 18;

const CODE_CUES = [
  { t: 0.00, startLine: toMergedLine('scene', 30), endLine: toMergedLine('scene', 36) },
  { t: 0.78, startLine: toMergedLine('leaves', 4), endLine: toMergedLine('leaves', 10) },
  { t: 1.62, startLine: toMergedLine('leaves', 690), endLine: toMergedLine('leaves', 696) },
  { t: 2.42, startLine: toMergedLine('petals', 31), endLine: toMergedLine('petals', 37) },
  { t: 3.30, startLine: toMergedLine('petals', 540), endLine: toMergedLine('petals', 546) },
  { t: 4.15, startLine: toMergedLine('shader', 245), endLine: toMergedLine('shader', 251) },
  { t: 4.98, startLine: toMergedLine('flower', 395), endLine: toMergedLine('flower', 401) },
  { t: 5.82, startLine: toMergedLine('particles', 1), endLine: toMergedLine('particles', 7) },
  { t: 6.62, startLine: toMergedLine('scene', 228), endLine: toMergedLine('scene', 234) },
  { t: 7.42, startLine: toMergedLine('butterfly', 285), endLine: toMergedLine('butterfly', 291) },
];

const JS_KEYWORDS = new Set([
  'import', 'export', 'from', 'const', 'let', 'var', 'function', 'return',
  'for', 'if', 'else', 'new', 'true', 'false', 'null', 'undefined', 'of', 'in',
]);

const CODE_TYPES = new Set([
  'float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'mat2', 'mat3', 'mat4', 'THREE',
]);

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(line) {
  if (!line) return '&nbsp;';
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return `<span class="tok-comment">${escapeHtml(line)}</span>`;
  }

  const tokenRegex = /('[^']*'|"[^"]*"|`[^`]*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let html = '';
  let cursor = 0;
  let match;

  while ((match = tokenRegex.exec(line)) !== null) {
    html += escapeHtml(line.slice(cursor, match.index));
    const token = match[0];
    const next = line[tokenRegex.lastIndex] || '';
    if (/^['"`]/.test(token)) html += `<span class="tok-string">${escapeHtml(token)}</span>`;
    else if (/^\d/.test(token)) html += `<span class="tok-number">${token}</span>`;
    else if (JS_KEYWORDS.has(token)) html += `<span class="tok-keyword">${token}</span>`;
    else if (CODE_TYPES.has(token)) html += `<span class="tok-type">${token}</span>`;
    else if (/^u[A-Z]/.test(token) || /^v[A-Z]/.test(token)) html += `<span class="tok-uniform">${token}</span>`;
    else if (next === '(') html += `<span class="tok-fn">${token}</span>`;
    else html += escapeHtml(token);
    cursor = tokenRegex.lastIndex;
  }

  return html + escapeHtml(line.slice(cursor));
}

export function createCodeEditor({ codeBodyEl, statusPillEl, statusTextEl }) {
  let windowStart = -1;
  let activeLine = -1;
  let revealUpTo = null;
  let visibleRows = [];

  function renderWindow(centerLine) {
    const centerIndex = Math.max(0, Math.min(RAW_LINES.length - 1, centerLine - 1));
    const maxStart = Math.max(0, RAW_LINES.length - VISIBLE_ROWS);
    const nextStart = Math.max(0, Math.min(maxStart, centerIndex - 6));
    if (nextStart === windowStart && visibleRows.length) return;

    windowStart = nextStart;
    const fragment = document.createDocumentFragment();
    visibleRows = [];
    const end = Math.min(RAW_LINES.length, nextStart + VISIBLE_ROWS);

    for (let sourceIndex = nextStart; sourceIndex < end; sourceIndex++) {
      const row = document.createElement('div');
      row.className = 'code-line';
      row.innerHTML = `<span class="line-num">${sourceIndex + 1}</span><span class="line-code">${highlightLine(RAW_LINES[sourceIndex])}</span>`;
      if (revealUpTo !== null && sourceIndex > revealUpTo) row.classList.add('is-pending');
      fragment.appendChild(row);
      visibleRows.push(row);
    }

    codeBodyEl.replaceChildren(fragment);
    activeLine = -1;
  }

  function updatePendingLines(target) {
    if (target === null) {
      if (revealUpTo !== null) {
        for (const row of visibleRows) row.classList.remove('is-pending');
      }
      revealUpTo = null;
      return;
    }

    const nextReveal = Math.max(0, Math.min(RAW_LINES.length - 1, target - 1));
    if (revealUpTo === null || nextReveal < revealUpTo) {
      for (let i = 0; i < visibleRows.length; i++) {
        visibleRows[i].classList.toggle('is-pending', windowStart + i > nextReveal);
      }
    } else if (nextReveal > revealUpTo) {
      for (let i = 0; i < visibleRows.length; i++) {
        const sourceIndex = windowStart + i;
        if (sourceIndex > revealUpTo && sourceIndex <= nextReveal) {
          visibleRows[i].classList.remove('is-pending');
        }
      }
    }
    revealUpTo = nextReveal;
  }

  function setActiveLine(lineNumber, revealLine = null) {
    const sourceIndex = Math.max(0, Math.min(RAW_LINES.length - 1, lineNumber - 1));
    if (sourceIndex < windowStart || sourceIndex >= windowStart + visibleRows.length) {
      renderWindow(sourceIndex + 1);
    }

    if (activeLine !== sourceIndex) {
      if (activeLine >= windowStart && activeLine < windowStart + visibleRows.length) {
        visibleRows[activeLine - windowStart]?.classList.remove('is-active');
      }
      visibleRows[sourceIndex - windowStart]?.classList.add('is-active');
      activeLine = sourceIndex;
    }

    updatePendingLines(revealLine);
  }

  function reset() {
    windowStart = -1;
    activeLine = -1;
    revealUpTo = null;
    renderWindow(34);
    setActiveLine(34, 36);
    statusPillEl.classList.remove('is-live');
    statusTextEl.textContent = 'RENDERING';
  }

  function update(state) {
    const editorTime = state.seqTime;
    const isLive = state.isComplete;
    statusPillEl.classList.toggle('is-live', isLive);
    statusTextEl.textContent = isLive ? 'LIVE' : 'RENDERING';

    if (editorTime < 8.2) {
      let cueIndex = 0;
      for (let i = 0; i < CODE_CUES.length; i++) {
        if (editorTime >= CODE_CUES[i].t) cueIndex = i;
      }
      const cue = CODE_CUES[cueIndex];
      const nextTime = cueIndex + 1 < CODE_CUES.length ? CODE_CUES[cueIndex + 1].t : 8.2;
      const progress = Math.max(0, Math.min(1, (editorTime - cue.t) / Math.max(0.1, nextTime - cue.t)));
      const currentLine = Math.floor(cue.startLine + (cue.endLine - cue.startLine) * progress);
      setActiveLine(currentLine, currentLine + 2);
    } else {
      const idleLine = 235 + Math.floor(((Math.sin(state.idleTime * 0.12) + 1) * 0.5) * 24);
      setActiveLine(idleLine, null);
    }
  }

  reset();
  return { update, reset };
}
