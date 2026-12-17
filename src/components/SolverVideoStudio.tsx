import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import type {
  SolverLanguage,
  SolverResult,
  SolverVideoScene,
} from "../lib/api";
import { api } from "../lib/api";
import { solverHtmlToSections } from "../lib/solverHtml";
import "./SolverVideoStudio.css";

type SolverVideoStudioProps = {
  open: boolean;
  isGeneratingScenes: boolean;
  result: SolverResult;
  language: SolverLanguage;
  statement: string;
  warning?: string;
  onClose: () => void;
};

type Viz = SolverVideoScene["visualization"];
type AccentName = "blue" | "violet" | "amber";

type VideoScene = {
  eyebrow: string;
  title: string;
  body: string[];
  narration: string;
  accent: AccentName;
  codeLines?: string[];
  visualization?: Viz;
};

type Timeline = { starts: number[]; durations: number[]; total: number };
type Region = { top: number; bottom: number };
type DrawInfo = {
  localMs: number;
  durationMs: number;
  progress: number;
  accent: string;
  prev?: VideoScene;
};
type FitResult = {
  font: string;
  size: number;
  lh: number;
  gap: number;
  blocks: string[][];
  height: number;
};

/* ------------------------------------------------------------------ */
/* Hằng số                                                             */
/* ------------------------------------------------------------------ */

// Mọi toạ độ vẽ theo hệ 720x1280; canvas xuất ra có thể lớn hơn (scale tự động).
const W = 720;
const H = 1280;
const EXPORT_WIDTH = 1080;
const EXPORT_HEIGHT = 1920;
const TRANSITION_MS = 450;
const END_HOLD_MS = 600;

const SANS =
  '"Be Vietnam Pro", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MONO =
  '"IBM Plex Mono", "JetBrains Mono", "SFMono-Regular", Consolas, Menlo, "Courier New", monospace';

const COLORS = {
  background: "#070C1B",
  grid: "rgba(177, 191, 226, 0.045)",
  ivory: "#F6F1DF",
  muted: "#B6BED4",
  blue: "#4167E8",
  violet: "#814BC6",
  amber: "#E4A84D",
  panel: "rgba(10, 17, 38, 0.9)",
} as const;

/* ------------------------------------------------------------------ */
/* Làm sạch LaTeX / Markdown -> chữ thường để vẽ lên canvas            */
/* ------------------------------------------------------------------ */

const SYMBOLS: Record<string, string> = {
  ge: "≥",
  geq: "≥",
  le: "≤",
  leq: "≤",
  ne: "≠",
  neq: "≠",
  cdot: "·",
  times: "×",
  div: "÷",
  pm: "±",
  mp: "∓",
  to: "→",
  rightarrow: "→",
  Rightarrow: "⇒",
  implies: "⇒",
  leftarrow: "←",
  leftrightarrow: "↔",
  Leftrightarrow: "⇔",
  infty: "∞",
  ldots: "…",
  dots: "…",
  cdots: "…",
  vdots: "⋮",
  sum: "Σ",
  prod: "∏",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  subseteq: "⊆",
  cup: "∪",
  cap: "∩",
  emptyset: "∅",
  varnothing: "∅",
  approx: "≈",
  equiv: "≡",
  mid: "∣",
  oplus: "⊕",
  land: "∧",
  lor: "∨",
  lfloor: "⌊",
  rfloor: "⌋",
  lceil: "⌈",
  rceil: "⌉",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  varepsilon: "ε",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  sigma: "σ",
  phi: "φ",
  omega: "ω",
  Delta: "Δ",
  Sigma: "Σ",
  Omega: "Ω",
  log: "log",
  ln: "ln",
  lg: "lg",
  max: "max",
  min: "min",
  gcd: "gcd",
  lcm: "lcm",
  bmod: "mod",
  mod: "mod",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  quad: " ",
  qquad: " ",
};

const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "−": "⁻",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
};

const SUB: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "−": "₋",
  "(": "₍",
  ")": "₎",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  m: "ₘ",
  n: "ₙ",
};

function toScript(value: string, map: Record<string, string>, marker: string) {
  const text = value.trim();
  const chars = [...text];
  if (chars.length > 0 && chars.every((char) => char in map)) {
    return chars.map((char) => map[char]).join("");
  }
  return chars.length > 1 ? `${marker}(${text})` : `${marker}${text}`;
}

function wrapIfComplex(value: string) {
  const text = value.trim();
  return /^[\w.√]+$/.test(text) ? text : `(${text})`;
}

function cleanMath(input: string | undefined | null): string {
  if (!input) return "";
  let s = input;

  // Ký tự thoát đặc biệt -> ký tự giữ chỗ để không bị xử lý nhầm.
  s = s.replace(/\\\\(?=[a-zA-Z])/g, "\\"); // "\\ge" (AI escape 2 lần) -> "\ge"
  s = s.replace(/\\\$/g, "\uE000");
  s = s.replace(/\\\\/g, " ");
  s = s.replace(/\\\{/g, "\uE001").replace(/\\\}/g, "\uE002");

  // Dấu phân cách công thức.
  s = s.replace(/\$\$?/g, "");
  s = s.replace(/\\[()[\]]/g, "");

  for (let pass = 0; pass < 6; pass += 1) {
    const before = s;
    s = s.replace(/\^\s*\{([^{}]*)\}/g, (_m, a: string) =>
      toScript(a, SUP, "^"),
    );
    s = s.replace(/_\s*\{([^{}]*)\}/g, (_m, a: string) =>
      toScript(a, SUB, "_"),
    );
    s = s.replace(
      /\\(?:text|textbf|textit|textrm|mathrm|mathbf|mathit|mathcal|mathbb|operatorname|mbox)\s*\{([^{}]*)\}/g,
      "$1",
    );
    s = s.replace(
      /\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,
      (_m, a: string, b: string) => `${wrapIfComplex(a)}/${wrapIfComplex(b)}`,
    );
    s = s.replace(
      /\\sqrt\s*\{([^{}]*)\}/g,
      (_m, a: string) => `√${wrapIfComplex(a)}`,
    );
    s = s.replace(/\\pmod\s*\{([^{}]*)\}/g, " (mod $1)");
    s = s.replace(
      /\\(?:left|right|bigl|bigr|Bigl|Bigr|big|Big)(?![a-zA-Z])/g,
      "",
    );
    if (s === before) break;
  }

  // Mũ / chỉ số không có ngoặc: 10^6, a_i (nhưng không đụng tới max_value, a ^ b).
  s = s.replace(/\^(-?\d+)/g, (_m, a: string) => toScript(a, SUP, "^"));
  s = s.replace(/\^([A-Za-z])(?![A-Za-z0-9])/g, (_m, a: string) =>
    toScript(a, SUP, "^"),
  );
  s = s.replace(/_(\d+)(?![A-Za-z])/g, (_m, a: string) =>
    toScript(a, SUB, "_"),
  );
  s = s.replace(/_([A-Za-z])(?![A-Za-z0-9])/g, (_m, a: string) =>
    toScript(a, SUB, "_"),
  );

  s = s.replace(/\\[,;:! ]/g, " ");
  s = s.replace(/\\([%_&#])/g, "$1");
  s = s.replace(
    /\\([a-zA-Z]+)/g,
    (match, name: string, offset: number, whole: string) => {
      const symbol = SYMBOLS[name] ?? name;
      // \log\log N -> "log log N": chèn khoảng trắng khi từ đứng liền chữ cái sau nó.
      const glued =
        /^[A-Za-z]+$/.test(symbol) &&
        /[A-Za-z\\]/.test(whole[offset + match.length] ?? "");
      return glued ? `${symbol} ` : symbol;
    },
  );

  // Ngoặc nhóm còn sót của LaTeX -> bỏ; ngoặc thoát -> khôi phục.
  s = s.replace(/[{}]/g, "");
  s = s
    .replace(/\uE001/g, "{")
    .replace(/\uE002/g, "}")
    .replace(/\uE000/g, "$");

  // Ký hiệu lập trình thường gặp trong văn bản.
  s = s
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥")
    .replace(/!=/g, "≠")
    .replace(/->/g, "→");

  // Markdown.
  s = s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`+/g, "")
    .replace(/^#{1,6}\s+/gm, "");

  return s
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

const SUP_TO_ASCII: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "âm ",
};

// Văn bản cho giọng đọc: đọc được các ký hiệu toán.
function toSpeech(text: string) {
  return text
    .replace(/≥/g, " lớn hơn hoặc bằng ")
    .replace(/≤/g, " nhỏ hơn hoặc bằng ")
    .replace(/≠/g, " khác ")
    .replace(/[·×]/g, " nhân ")
    .replace(/→/g, " suy ra ")
    .replace(/≈/g, " xấp xỉ ")
    .replace(/√/g, " căn ")
    .replace(/Σ/g, " tổng ")
    .replace(/∞/g, " vô cùng ")
    .replace(
      /([0-9A-Za-z)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g,
      (_m, base: string, sup: string) =>
        `${base} mũ ${[...sup].map((char) => SUP_TO_ASCII[char] ?? char).join("")} `,
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Dựng danh sách cảnh                                                 */
/* ------------------------------------------------------------------ */

function cleanViz(viz: Viz): Viz {
  return {
    ...viz,
    label: cleanMath(viz.label),
    items: (viz.items ?? []).map((item) => cleanMath(item)),
    pointers: (viz.pointers ?? []).map((pointer) => ({
      ...pointer,
      label: cleanMath(pointer.label),
    })),
    formula: viz.formula ? cleanMath(viz.formula) : viz.formula,
  };
}

function trimCode(code: string | undefined) {
  const lines = (code ?? "").replace(/\r/g, "").split("\n");
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
  return lines.slice(0, 14);
}

function buildScenes(
  result: SolverResult,
  language: SolverLanguage,
  statement: string,
): VideoScene[] {
  const heading = cleanMath(statement.match(/^\s*#\s+(.+)$/m)?.[1]);
  const languageName =
    language === "cpp17"
      ? "C++17"
      : language === "python"
        ? "Python"
        : "Pascal";
  const summary = cleanMath(result.summary);
  const htmlSections = solverHtmlToSections(result.html ?? "").slice(0, 6);
  const codeLines = trimCode(result.code[language]);

  const generatedScenes: VideoScene[] = (result.videoScenes ?? []).map(
    (scene, index) => {
      const visualization = scene.visualization
        ? cleanViz(scene.visualization)
        : undefined;
      return {
        eyebrow: visualization?.label || `Ý TƯỞNG · BƯỚC ${index + 1}`,
        title: cleanMath(scene.title),
        body: [],
        narration: cleanMath(scene.narration),
        accent: index % 2 === 0 ? "violet" : "blue",
        visualization,
      };
    },
  );

  const scenes: VideoScene[] = [
    {
      eyebrow: "GIẢI THUẬT · LỜI GIẢI",
      title: heading || "Cùng tìm cách giải",
      body: summary ? [summary] : [],
      narration: summary,
      accent: "blue",
    },
  ];

  if (generatedScenes.length > 0) {
    scenes.push(...generatedScenes);
  } else {
    htmlSections.forEach((section, index) => {
      const paragraphs = section.paragraphs
        .map((paragraph) => cleanMath(paragraph))
        .filter(Boolean)
        .slice(0, 3);
      scenes.push({
        eyebrow: `Ý TƯỞNG · BƯỚC ${index + 1}`,
        title: cleanMath(section.title),
        body: paragraphs,
        narration: paragraphs.join(" "),
        accent: index % 2 === 0 ? "violet" : "blue",
      });
    });
  }

  const timeText = cleanMath(result.complexity.time);
  const memoryText = cleanMath(result.complexity.memory);
  scenes.push(
    {
      eyebrow: "PHÂN TÍCH",
      title: "Chi phí thuật toán",
      body: [`Thời gian: ${timeText}`, `Bộ nhớ: ${memoryText}`],
      narration:
        `Độ phức tạp thời gian là ${timeText}; ` +
        `độ phức tạp bộ nhớ là ${memoryText}.`,
      accent: "blue",
    },
    {
      eyebrow: "CÀI ĐẶT",
      title: `Code ${languageName}`,
      body: [],
      narration: `Cuối cùng, đây là phần cài đặt chính bằng ${languageName}.`,
      accent: "violet",
      codeLines,
    },
  );

  return scenes;
}

function getSceneDuration(scene: VideoScene) {
  const wordCount = toSpeech(scene.narration)
    .split(/\s+/)
    .filter(Boolean).length;
  const estimatedNarrationTime = (wordCount / 2.4) * 1000 + 3000;
  return Math.max(6500, Math.min(20000, estimatedNarrationTime));
}

function getBlobDuration(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.preload = "metadata";
    let settled = false;
    const finish = (duration: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    audio.addEventListener(
      "loadedmetadata",
      () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          finish(audio.duration);
          return;
        }
        // Một số file MP3 trả duration=Infinity; seek tới cuối để lấy thời lượng thật.
        if (audio.duration === Infinity) {
          audio.currentTime = 1e10;
          audio.addEventListener(
            "timeupdate",
            () => {
              const duration = Number.isFinite(audio.duration)
                ? audio.duration
                : 0;
              if (duration > 0) finish(duration);
            },
            { once: true },
          );
        }
      },
      { once: true },
    );
    window.setTimeout(() => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (duration > 0) finish(duration);
      else finish(0);
    }, 4000);
    audio.addEventListener(
      "error",
      () => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        reject(new Error("Không thể đọc độ dài file giọng nói."));
      },
      { once: true },
    );
  });
}

function buildTimeline(
  scenes: VideoScene[],
  audioDurations: number[] = [],
): Timeline {
  const durations = scenes.map((scene, index) => {
    const audioDuration = audioDurations[index];
    if (Number.isFinite(audioDuration) && audioDuration > 0) {
      return Math.max(3500, Math.ceil(audioDuration * 1000) + 900);
    }
    return getSceneDuration(scene);
  });
  const starts: number[] = [];
  let total = 0;
  durations.forEach((duration) => {
    starts.push(total);
    total += duration;
  });
  return { starts, durations, total };
}

function locateScene(timeline: Timeline, time: number) {
  for (let index = timeline.starts.length - 1; index >= 0; index -= 1) {
    if (time >= timeline.starts[index]) return index;
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* Tiện ích toán / màu                                                 */
/* ------------------------------------------------------------------ */

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOutBack = (t: number) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function rgba(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

function mixHex(a: string, b: string, t: number) {
  const from = hexToRgb(a);
  const to = hexToRgb(b);
  const mixed = from.map((value, index) =>
    Math.round(lerp(value, to[index], t)),
  );
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function fade(ctx: CanvasRenderingContext2D, alpha: number, draw: () => void) {
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * clamp01(alpha);
  draw();
  ctx.globalAlpha = base;
}

/* ------------------------------------------------------------------ */
/* Chữ trên canvas: xuống dòng, co chữ vừa khung, cắt bằng "…"          */
/* ------------------------------------------------------------------ */

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number,
) {
  const parts: string[] = [];
  let current = "";
  for (const char of word) {
    if (current && ctx.measureText(current + char).width > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const lines: string[] = [];
  text.split(/\n/).forEach((paragraph) => {
    let line = "";
    paragraph
      .split(/\s+/)
      .filter(Boolean)
      .forEach((word) => {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
          return;
        }
        if (line) lines.push(line);
        if (ctx.measureText(word).width <= maxWidth) {
          line = word;
        } else {
          const parts = breakLongWord(ctx, word, maxWidth);
          lines.push(...parts.slice(0, -1));
          line = parts[parts.length - 1] ?? "";
        }
      });
    if (line) lines.push(line);
  });
  return lines;
}

function ellipsize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text.replace(/…$/, "");
  while (
    trimmed.length > 1 &&
    ctx.measureText(`${trimmed}…`).width > maxWidth
  ) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

function fitParagraphs(
  ctx: CanvasRenderingContext2D,
  paragraphs: string[],
  maxWidth: number,
  maxHeight: number,
  maxSize: number,
  minSize: number,
  weight: number,
  family: string,
  ratio: number,
  gap = 0,
): FitResult {
  const list = paragraphs.filter((paragraph) => paragraph.trim());
  const measure = (size: number) => {
    ctx.font = `${weight} ${size}px ${family}`;
    const blocks = list.map((paragraph) =>
      wrapCanvasText(ctx, paragraph, maxWidth),
    );
    const lh = Math.round(size * ratio);
    const lines = blocks.reduce((count, block) => count + block.length, 0);
    return {
      blocks,
      lh,
      height: lines * lh + gap * Math.max(0, blocks.length - 1),
    };
  };

  for (let size = maxSize; size >= minSize; size -= 2) {
    const fit = measure(size);
    if (fit.height <= maxHeight) {
      return { font: `${weight} ${size}px ${family}`, size, gap, ...fit };
    }
  }

  // Vẫn tràn ở cỡ chữ nhỏ nhất: cắt bớt dòng, thêm "…".
  const fit = measure(minSize);
  let allowed = Math.max(
    1,
    Math.floor((maxHeight - gap * Math.max(0, fit.blocks.length - 1)) / fit.lh),
  );
  const trimmed: string[][] = [];
  for (const block of fit.blocks) {
    if (allowed <= 0) break;
    if (block.length <= allowed) {
      trimmed.push(block);
      allowed -= block.length;
    } else {
      const cut = block.slice(0, allowed);
      cut[cut.length - 1] = ellipsize(ctx, `${cut[cut.length - 1]}…`, maxWidth);
      trimmed.push(cut);
      allowed = 0;
    }
  }
  const lines = trimmed.reduce((count, block) => count + block.length, 0);
  return {
    font: `${weight} ${minSize}px ${family}`,
    size: minSize,
    lh: fit.lh,
    gap,
    blocks: trimmed,
    height: lines * fit.lh + gap * Math.max(0, trimmed.length - 1),
  };
}

function drawBlocks(
  ctx: CanvasRenderingContext2D,
  fit: FitResult,
  x: number,
  top: number,
  lineAlpha: (index: number, total: number) => number,
) {
  ctx.font = fit.font;
  const total = fit.blocks.reduce((count, block) => count + block.length, 0);
  let index = 0;
  let y = top;
  fit.blocks.forEach((block) => {
    block.forEach((line) => {
      const baseline = y + fit.lh / 2 + fit.size * 0.34;
      fade(ctx, lineAlpha(index, total), () => ctx.fillText(line, x, baseline));
      index += 1;
      y += fit.lh;
    });
    y += fit.gap;
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/* Hình minh hoạ                                                       */
/* ------------------------------------------------------------------ */

function drawSequence(
  ctx: CanvasRenderingContext2D,
  viz: Viz,
  region: Region,
  info: DrawInfo,
) {
  const items = (viz.items ?? []).slice(0, 30);
  const pointers = viz.pointers ?? [];
  const highlights = viz.highlights ?? [];
  const { localMs, progress, accent, prev } = info;
  const count = items.length;
  if (count === 0) return;

  const rows = Math.ceil(count / 10);
  const perRow = Math.ceil(count / rows);
  const gap = 8;
  const cellWidth = Math.min(88, (608 - gap * (perRow - 1)) / perRow);
  const cellHeight = Math.max(46, Math.min(92, cellWidth * 1.1));

  const stacks = new Map<number, number>();
  const stackOf = pointers.map((pointer) => {
    const key = Math.max(0, Math.min(count - 1, pointer.index));
    const order = stacks.get(key) ?? 0;
    stacks.set(key, order + 1);
    return order;
  });
  const maxStack = Math.max(1, ...stacks.values());
  const pointerSpace = pointers.length > 0 ? 64 + (maxStack - 1) * 34 : 0;
  const rowGap = pointerSpace + 46;
  const blockHeight =
    pointerSpace + rows * cellHeight + (rows - 1) * rowGap + 30;
  const top =
    region.top + Math.max(0, (region.bottom - region.top - blockHeight) / 2);
  const cellsTop = top + pointerSpace;

  const position = (rawIndex: number) => {
    const index = Math.max(0, Math.min(count - 1, rawIndex));
    const row = Math.floor(index / perRow);
    const col = index % perRow;
    const rowItems = Math.min(perRow, count - row * perRow);
    const rowWidth = rowItems * cellWidth + (rowItems - 1) * gap;
    return {
      x: (W - rowWidth) / 2 + col * (cellWidth + gap),
      y: cellsTop + row * (cellHeight + rowGap),
    };
  };

  const prevViz = prev?.visualization;
  const sameItems =
    prevViz?.kind === "sequence" &&
    JSON.stringify(prevViz.items ?? []) === JSON.stringify(viz.items ?? []);
  const ramp = easeOutCubic((localMs - 200) / 500);
  const pulse = 0.78 + 0.22 * Math.sin(localMs / 240);
  const plainSweep = highlights.length === 0 && pointers.length === 0;

  ctx.textAlign = "center";
  items.forEach((item, index) => {
    const { x, y } = position(index);
    const appear = sameItems
      ? 1
      : easeOutBack((localMs - 120 - index * 35) / 340);
    if (appear <= 0) return;
    const lit = highlights.includes(index);
    const sweepGlow = plainSweep
      ? Math.max(0, 1 - Math.abs(progress * count - (index + 0.5)))
      : 0;
    const glow = lit ? ramp * pulse : sweepGlow;

    ctx.save();
    ctx.translate(x + cellWidth / 2, y + cellHeight / 2);
    ctx.scale(appear, appear);
    ctx.globalAlpha *= clamp01(appear);
    ctx.fillStyle = COLORS.panel;
    roundedRect(
      ctx,
      -cellWidth / 2,
      -cellHeight / 2,
      cellWidth,
      cellHeight,
      12,
    );
    ctx.fill();
    if (glow > 0.01) {
      ctx.fillStyle = rgba(accent, 0.5 * glow);
      ctx.fill();
    }
    ctx.strokeStyle =
      glow > 0.02
        ? rgba(accent, 0.35 + 0.65 * glow)
        : "rgba(182, 190, 212, 0.25)";
    ctx.lineWidth = 1 + glow * 1.5;
    ctx.stroke();

    let size = 28;
    ctx.font = `600 ${size}px ${SANS}`;
    while (size > 12 && ctx.measureText(item).width > cellWidth - 10) {
      size -= 1;
      ctx.font = `600 ${size}px ${SANS}`;
    }
    ctx.fillStyle = COLORS.ivory;
    ctx.fillText(ellipsize(ctx, item, cellWidth - 10), 0, size * 0.34);
    ctx.restore();

    if (cellWidth >= 30) {
      fade(ctx, appear, () => {
        ctx.fillStyle = COLORS.muted;
        ctx.font = `400 14px ${MONO}`;
        ctx.fillText(String(index), x + cellWidth / 2, y + cellHeight + 22);
      });
    }
  });

  pointers.forEach((pointer, pointerIndex) => {
    const target = position(pointer.index);
    const previous =
      prevViz?.kind === "sequence"
        ? (prevViz.pointers ?? []).find(
            (candidate) => candidate.label === pointer.label,
          )
        : undefined;
    let px = target.x + cellWidth / 2;
    let py = target.y;
    let alpha = 1;
    let dropOffset = 0;
    if (previous) {
      const start = position(previous.index);
      const m = easeInOutCubic((localMs - 100) / 650);
      px = lerp(start.x, target.x, m) + cellWidth / 2;
      py = lerp(start.y, target.y, m);
    } else {
      const a = easeOutCubic((localMs - 300) / 400);
      alpha = a;
      dropOffset = -14 * (1 - a);
    }
    const labelY = py - 28 - stackOf[pointerIndex] * 34 + dropOffset;
    fade(ctx, alpha, () => {
      ctx.fillStyle = accent;
      ctx.font = `600 22px ${MONO}`;
      ctx.fillText(pointer.label, px, labelY);
      if (stackOf[pointerIndex] === 0) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, labelY + 10);
        ctx.lineTo(px, py - 12);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(px - 6, py - 18);
        ctx.lineTo(px, py - 8);
        ctx.lineTo(px + 6, py - 18);
        ctx.stroke();
      }
    });
  });
  ctx.textAlign = "left";
}

function drawSteps(
  ctx: CanvasRenderingContext2D,
  viz: Viz,
  region: Region,
  info: DrawInfo,
) {
  const items = (viz.items ?? []).slice(0, 6);
  const highlights = viz.highlights ?? [];
  const { localMs, progress, accent } = info;
  const count = items.length;
  if (count === 0) return;

  const gap = 14;
  const available = region.bottom - region.top;
  const itemHeight = Math.min(116, (available - gap * (count - 1)) / count);
  const blockHeight = count * itemHeight + gap * (count - 1);
  const top = region.top + Math.max(0, (available - blockHeight) / 2);
  const sweep = Math.min(count - 1, Math.floor(progress * count));
  const left = 56;
  const width = 608;
  const badgeRadius = Math.max(14, Math.min(22, itemHeight * 0.3));

  items.forEach((item, index) => {
    const appear = easeOutCubic((localMs - 80 - index * 90) / 380);
    if (appear <= 0) return;
    const y = top + index * (itemHeight + gap);
    const lit = highlights.includes(index) || index === sweep;
    const done = index < sweep;
    const centerX = left + 20 + badgeRadius;
    const centerY = y + itemHeight / 2;

    ctx.save();
    ctx.globalAlpha *= appear * (lit ? 1 : done ? 0.85 : 0.62);
    ctx.translate((1 - appear) * 30, 0);

    ctx.fillStyle = COLORS.panel;
    roundedRect(ctx, left, y, width, itemHeight, 18);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = rgba(accent, 0.2);
      ctx.fill();
    }
    ctx.strokeStyle = lit ? accent : "rgba(182, 190, 212, 0.22)";
    ctx.lineWidth = lit ? 2 : 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY, badgeRadius, 0, Math.PI * 2);
    ctx.fillStyle = done
      ? accent
      : lit
        ? rgba(accent, 0.35)
        : "rgba(8, 14, 33, 0.9)";
    ctx.fill();
    ctx.strokeStyle = done || lit ? accent : COLORS.muted;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = done
      ? COLORS.background
      : lit
        ? COLORS.ivory
        : COLORS.muted;
    ctx.font = `600 ${Math.round(badgeRadius * 0.9)}px ${MONO}`;
    ctx.fillText(
      done ? "✓" : String(index + 1),
      centerX,
      centerY + badgeRadius * 0.32,
    );
    ctx.textAlign = "left";

    const textX = centerX + badgeRadius + 18;
    const textWidth = left + width - 20 - textX;
    const fit = fitParagraphs(
      ctx,
      [item],
      textWidth,
      itemHeight - 20,
      26,
      15,
      500,
      SANS,
      1.25,
    );
    ctx.fillStyle = COLORS.ivory;
    drawBlocks(ctx, fit, textX, centerY - fit.height / 2, () => 1);

    if (index < count - 1) {
      ctx.strokeStyle = done ? accent : "rgba(182, 190, 212, 0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(centerX, y + itemHeight);
      ctx.lineTo(centerX, y + itemHeight + gap);
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawFormula(
  ctx: CanvasRenderingContext2D,
  viz: Viz,
  region: Region,
  info: DrawInfo,
) {
  const raw = viz.formula ?? "";
  const text =
    raw.length > 28 ? raw.split(/;\s*/).filter(Boolean).join(";\n") : raw;
  const { localMs, accent } = info;
  const available = region.bottom - region.top;
  const fit = fitParagraphs(
    ctx,
    [text],
    560,
    Math.min(380, Math.max(80, available - 80)),
    42,
    22,
    500,
    MONO,
    1.45,
  );
  const panelHeight = fit.height + 72;
  const top = region.top + Math.max(0, (available - panelHeight) / 2);
  const appear = easeOutCubic(localMs / 450);

  ctx.save();
  ctx.globalAlpha *= appear;
  ctx.fillStyle = rgba(accent, 0.14);
  roundedRect(ctx, 40, top, 640, panelHeight, 22);
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.5);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const total = fit.blocks.reduce(
    (count, block) => count + block.reduce((n, line) => n + line.length, 0),
    0,
  );
  const typeDuration = Math.min(2400, 35 * total + 300);
  let remaining = Math.floor(clamp01((localMs - 300) / typeDuration) * total);

  ctx.font = fit.font;
  ctx.fillStyle = COLORS.ivory;
  let y = top + 36;
  fit.blocks.forEach((block) => {
    block.forEach((line) => {
      const fullWidth = ctx.measureText(line).width;
      const shown = line.slice(0, Math.max(0, remaining));
      remaining -= line.length;
      ctx.fillText(
        shown,
        (W - fullWidth) / 2,
        y + fit.lh / 2 + fit.size * 0.34,
      );
      y += fit.lh;
    });
  });
  ctx.restore();
}

function drawList(
  ctx: CanvasRenderingContext2D,
  viz: Viz,
  region: Region,
  info: DrawInfo,
) {
  const raw = (viz.items ?? []).filter((item) => item.trim());
  const items = (raw.length > 0 ? raw : [viz.label])
    .filter(Boolean)
    .slice(0, 6);
  if (items.length === 0) return;
  const { localMs, accent } = info;
  const fit = fitParagraphs(
    ctx,
    items,
    570,
    region.bottom - region.top,
    34,
    20,
    400,
    SANS,
    1.4,
    22,
  );

  ctx.font = fit.font;
  let y =
    region.top +
    Math.max(0, (region.bottom - region.top - fit.height) / 2 - 40);
  fit.blocks.forEach((block, blockIndex) => {
    const appear = easeOutCubic((localMs - 100 - blockIndex * 180) / 400);
    fade(ctx, appear, () => {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(66, y + fit.lh / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ivory;
      block.forEach((line, lineIndex) => {
        ctx.fillText(
          line,
          92 + (1 - appear) * 16,
          y + lineIndex * fit.lh + fit.lh / 2 + fit.size * 0.34,
        );
      });
    });
    y += block.length * fit.lh + fit.gap;
  });
}

function drawVisualization(
  ctx: CanvasRenderingContext2D,
  viz: Viz,
  region: Region,
  info: DrawInfo,
) {
  if (viz.kind === "sequence" && (viz.items ?? []).length > 0) {
    drawSequence(ctx, viz, region, info);
  } else if (viz.kind === "steps" && (viz.items ?? []).length > 0) {
    drawSteps(ctx, viz, region, info);
  } else if (viz.kind === "formula" && viz.formula) {
    drawFormula(ctx, viz, region, info);
  } else {
    drawList(ctx, viz, region, info);
  }
}

/* ------------------------------------------------------------------ */
/* Phụ đề, code, văn bản                                               */
/* ------------------------------------------------------------------ */

function splitSentences(text: string) {
  const parts = text.match(/[^.!?…;\n]+[.!?…;]*\s*/g) ?? [text];
  return parts.map((part) => part.trim()).filter(Boolean);
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  narration: string,
  info: DrawInfo,
) {
  const sentences = splitSentences(narration);
  if (sentences.length === 0) return;
  const { progress, durationMs, accent } = info;
  const totalChars = sentences.reduce(
    (count, sentence) => count + sentence.length,
    0,
  );

  const starts: number[] = [];
  let cumulative = 0;
  sentences.forEach((sentence) => {
    starts.push(0.04 + 0.92 * (cumulative / totalChars));
    cumulative += sentence.length;
  });
  let current = 0;
  starts.forEach((start, index) => {
    if (progress >= start) current = index;
  });
  const sinceStart = (progress - starts[current]) * durationMs;

  const fit = fitParagraphs(
    ctx,
    [sentences[current]],
    600,
    130,
    30,
    20,
    500,
    SANS,
    1.35,
  );
  const top = 1040 + (130 - fit.height) / 2;
  fade(ctx, sinceStart / 280, () => {
    ctx.fillStyle = rgba(accent, 0.9);
    roundedRect(ctx, 56, top, 4, fit.height, 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ivory;
    drawBlocks(
      ctx,
      fit,
      78,
      top + (1 - clamp01(sinceStart / 280)) * 8,
      () => 0.95,
    );
  });
}

function drawCode(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  region: Region,
  info: DrawInfo,
) {
  const visible = lines.map((line) =>
    line.replace(/\t/g, "    ").replace(/\s+$/, ""),
  );
  if (visible.length === 0) return;
  const { progress, accent } = info;
  const panelX = 36;
  const panelWidth = 648;
  const pad = 22;
  const gutter = 34;
  const innerWidth = panelWidth - pad * 2 - gutter;

  let size = 22;
  for (; size > 16; size -= 1) {
    ctx.font = `400 ${size}px ${MONO}`;
    const widest = Math.max(
      ...visible.map((line) => ctx.measureText(line || " ").width),
    );
    if (widest <= innerWidth) break;
  }
  ctx.font = `400 ${size}px ${MONO}`;
  const lh = Math.round(size * 1.75);
  const panelHeight = Math.min(
    region.bottom - region.top,
    visible.length * lh + pad * 2,
  );

  ctx.fillStyle = COLORS.panel;
  roundedRect(ctx, panelX, region.top, panelWidth, panelHeight, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(182, 190, 212, 0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const active = Math.max(
    0,
    Math.min(visible.length - 1, progress * visible.length - 0.5),
  );
  ctx.fillStyle = rgba(accent, 0.2);
  roundedRect(
    ctx,
    panelX + 10,
    region.top + pad + active * lh,
    panelWidth - 20,
    lh,
    8,
  );
  ctx.fill();

  visible.forEach((line, index) => {
    const baseline = region.top + pad + index * lh + lh / 2 + size * 0.34;
    const near = Math.abs(index - active) < 0.6;
    ctx.fillStyle = "rgba(182, 190, 212, 0.45)";
    ctx.font = `400 ${Math.max(11, size - 3)}px ${MONO}`;
    ctx.fillText(
      String(index + 1).padStart(2, " "),
      panelX + pad - 4,
      baseline,
    );
    ctx.font = `400 ${size}px ${MONO}`;
    ctx.fillStyle = near ? COLORS.ivory : COLORS.muted;
    ctx.fillText(
      ellipsize(ctx, line || " ", innerWidth),
      panelX + pad + gutter,
      baseline,
    );
  });
}

function drawBodyText(
  ctx: CanvasRenderingContext2D,
  body: string[],
  region: Region,
  info: DrawInfo,
) {
  if (body.length === 0) return;
  const { localMs, progress, accent } = info;
  const fit = fitParagraphs(
    ctx,
    body,
    580,
    region.bottom - region.top,
    body.length > 1 ? 34 : 36,
    22,
    400,
    SANS,
    1.45,
    26,
  );
  const barHeight = fit.height * easeOutCubic(localMs / 700);
  ctx.fillStyle = rgba(accent, 0.85);
  roundedRect(ctx, 56, region.top, 4, Math.max(0, barHeight), 2);
  ctx.fill();

  // Dòng đang "đọc" sáng rõ, các dòng sau mờ hơn: có cảm giác chạy theo lời đọc.
  const reading = clamp01((progress - 0.04) / 0.9);
  ctx.fillStyle = COLORS.ivory;
  drawBlocks(ctx, fit, 84, region.top, (index, total) => {
    const threshold = index / Math.max(1, total);
    return 0.3 + 0.7 * smoothstep(threshold - 0.04, threshold + 0.1, reading);
  });
}

/* ------------------------------------------------------------------ */
/* Vẽ một khung hình                                                   */
/* ------------------------------------------------------------------ */

function drawContent(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  info: DrawInfo,
) {
  const { accent } = info;

  ctx.font = `600 19px ${SANS}`;
  const eyebrow = ellipsize(ctx, scene.eyebrow, 560);
  const pillWidth = ctx.measureText(eyebrow).width + 40;
  ctx.fillStyle = rgba(accent, 0.18);
  roundedRect(ctx, 56, 128, pillWidth, 44, 22);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillText(eyebrow, 76, 157);

  const title = fitParagraphs(
    ctx,
    [scene.title],
    608,
    190,
    50,
    30,
    600,
    SANS,
    1.22,
  );
  ctx.fillStyle = COLORS.ivory;
  drawBlocks(ctx, title, 56, 204, () => 1);
  const titleBottom = 204 + title.height;

  ctx.fillStyle = accent;
  roundedRect(ctx, 56, titleBottom + 16, 64, 5, 3);
  ctx.fill();

  const contentTop = titleBottom + 52;

  if (scene.codeLines) {
    drawCode(ctx, scene.codeLines, { top: contentTop, bottom: 1160 }, info);
  } else if (scene.visualization) {
    drawVisualization(
      ctx,
      scene.visualization,
      { top: contentTop, bottom: 1000 },
      info,
    );
    drawCaption(ctx, scene.narration, info);
  } else {
    drawBodyText(ctx, scene.body, { top: contentTop, bottom: 1150 }, info);
  }
}

function drawBackground(ctx: CanvasRenderingContext2D, time: number) {
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Chuyển động nền theo thời gian toàn video nên không bị "giật" khi sang cảnh.
  const driftA = Math.sin(time / 2400) * 22;
  const driftB = Math.cos(time / 3100) * 18;
  const circles = [
    { x: 544 + driftA, y: 272 + driftB * 0.5, radius: 205, color: COLORS.blue },
    { x: 154 - driftA, y: 844 + driftB, radius: 180, color: COLORS.violet },
    {
      x: 530 + driftB,
      y: 1050 - driftA * 0.6,
      radius: 145,
      color: COLORS.amber,
    },
  ];
  circles.forEach((circle) => {
    const gradient = ctx.createRadialGradient(
      circle.x - circle.radius * 0.24,
      circle.y - circle.radius * 0.3,
      circle.radius * 0.06,
      circle.x,
      circle.y,
      circle.radius,
    );
    gradient.addColorStop(0, rgba(circle.color, 0.4));
    gradient.addColorStop(1, rgba(circle.color, 0));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(circle.x, circle.y, circle.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  index: number,
  count: number,
) {
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 18px ${MONO}`;
  ctx.fillText("GENTEST  /  VIDEO GIẢI BÀI", 56, 76);
  ctx.textAlign = "right";
  ctx.fillText(
    `${String(index + 1).padStart(2, "0")} — ${String(count).padStart(2, "0")}`,
    W - 56,
    76,
  );
  ctx.textAlign = "left";
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  time: number,
  timeline: Timeline,
  accent: string,
) {
  const barLeft = 56;
  const barWidth = W - 112;
  const barY = 1200;
  fade(ctx, 0.7, () => {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `400 16px ${SANS}`;
    ctx.fillText("Hiểu ý tưởng. Theo dõi từng bước.", 56, 1246);
  });
  ctx.fillStyle = "rgba(246, 241, 223, 0.16)";
  ctx.fillRect(barLeft, barY, barWidth, 4);
  const progress = timeline.total > 0 ? clamp01(time / timeline.total) : 0;
  ctx.fillStyle = accent;
  ctx.fillRect(barLeft, barY, barWidth * progress, 4);
  ctx.fillStyle = "rgba(246, 241, 223, 0.4)";
  timeline.starts.slice(1).forEach((start) => {
    const x = barLeft + barWidth * (start / timeline.total);
    ctx.fillRect(x - 1, barY - 4, 2, 12);
  });
  ctx.beginPath();
  ctx.arc(barLeft + barWidth * progress, barY + 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
}

function drawFrame(
  canvas: HTMLCanvasElement,
  scenes: VideoScene[],
  timeline: Timeline,
  time: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || scenes.length === 0) return;

  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const t = Math.max(0, Math.min(timeline.total, time));
  const index = locateScene(timeline, t);
  const scene = scenes[index];
  const prev = index > 0 ? scenes[index - 1] : undefined;
  const localMs = t - timeline.starts[index];
  const durationMs = timeline.durations[index];
  const progress = clamp01(localMs / durationMs);
  const inTransition = localMs < TRANSITION_MS;
  const eased = inTransition ? easeOutCubic(localMs / TRANSITION_MS) : 1;
  const accent =
    prev && inTransition
      ? mixHex(COLORS[prev.accent], COLORS[scene.accent], eased)
      : COLORS[scene.accent];

  drawBackground(ctx, t);
  drawHeader(ctx, index, scenes.length);

  if (prev && inTransition) {
    const prevDuration = timeline.durations[index - 1];
    ctx.save();
    ctx.globalAlpha = 1 - eased;
    ctx.translate(0, -18 * eased);
    drawContent(ctx, prev, {
      localMs: prevDuration,
      durationMs: prevDuration,
      progress: 1,
      accent: COLORS[prev.accent],
    });
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = eased;
  ctx.translate(0, (1 - eased) * 26);
  drawContent(ctx, scene, { localMs, durationMs, progress, accent, prev });
  ctx.restore();

  drawFooter(ctx, t, timeline, accent);
}

/* ------------------------------------------------------------------ */
/* Font                                                                */
/* ------------------------------------------------------------------ */

const VI_SAMPLE =
  "Tiếng Việt ăâêôơư đ ắằẳẵặ ấầẩẫậ ếềểễệ ốồổỗộ ớờởỡợ ứừửữự ỳýỷỹỵ 0123456789";

// Canvas không tự đợi font tải. Phải nạp trước (kèm mẫu chữ Việt để trình duyệt
// tải đúng subset "vietnamese") rồi mới vẽ / xuất video.
async function ensureFonts() {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const faces = [400, 500, 600].flatMap((weight) => [
    `${weight} 24px "Be Vietnam Pro"`,
    `${weight} 24px "IBM Plex Mono"`,
  ]);
  try {
    await Promise.all(
      faces.map((face) => document.fonts.load(face, VI_SAMPLE)),
    );
    await document.fonts.ready;
  } catch {
    /* dùng font dự phòng */
  }
}

function pickMimeType() {
  const mp4Types = ["video/mp4;codecs=avc1.42E01E", "video/mp4"];
  return mp4Types.find((type) => MediaRecorder.isTypeSupported(type));
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function SolverVideoStudio({
  open,
  isGeneratingScenes,
  result,
  language,
  statement,
  warning,
  onClose,
}: SolverVideoStudioProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoUrlRef = useRef<string | null>(null);
  const autoRenderScenesRef = useRef<VideoScene[] | null>(null);
  const ttsCacheRef = useRef<(Blob | null)[]>([]);
  const ttsCachePromiseRef = useRef<{
    scenes: VideoScene[];
    promise: Promise<Blob[]>;
  } | null>(null);
  const ttsDurationsRef = useRef<number[]>([]);
  const [activeScene, setActiveScene] = useState(0);
  const [ttsDurations, setTtsDurations] = useState<number[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportPercent, setExportPercent] = useState(0);
  const [exportMessage, setExportMessage] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoExtension, setVideoExtension] = useState("webm");
  const [exportTimeline, setExportTimeline] = useState<Timeline | null>(null);

  const scenes = useMemo(
    () => buildScenes(result, language, statement),
    [result, language, statement],
  );
  const timeline = useMemo(
    () => buildTimeline(scenes, ttsDurations),
    [scenes, ttsDurations],
  );

  const ensureTTSCache = useCallback(async () => {
    if (
      ttsCacheRef.current.length === scenes.length &&
      ttsCacheRef.current.every((blob) => blob !== null)
    ) {
      return ttsCacheRef.current as Blob[];
    }

    const pending = ttsCachePromiseRef.current;
    if (pending?.scenes === scenes) return pending.promise;

    const promise = Promise.all(
      scenes.map((scene) => api.synthesizeTTS(toSpeech(scene.narration))),
    )
      .then(async (blobs) => {
        const durations = await Promise.all(
          blobs.map((blob, index) =>
            getBlobDuration(blob).catch(
              () => getSceneDuration(scenes[index]) / 1000,
            ),
          ),
        );
        if (ttsCachePromiseRef.current?.scenes === scenes) {
          ttsCacheRef.current = blobs;
          ttsDurationsRef.current = durations;
          setTtsDurations(durations);
        }
        return blobs;
      })
      .finally(() => {
        if (ttsCachePromiseRef.current?.scenes === scenes) {
          ttsCachePromiseRef.current = null;
        }
      });
    ttsCachePromiseRef.current = { scenes, promise };
    return promise;
  }, [scenes]);

  // Có lời giải mới -> về đầu video (hiện khung đầu tiên đã vào trọn vẹn).
  useEffect(() => {
    setActiveScene(0);
    ttsCacheRef.current = [];
    ttsCachePromiseRef.current = null;
    ttsDurationsRef.current = [];
    setTtsDurations([]);
  }, [scenes]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const renderVideo = useCallback(async () => {
    if (!("MediaRecorder" in window)) {
      setExportMessage(
        "Trình duyệt này chưa hỗ trợ xuất video. Hãy dùng Chrome, Edge hoặc Safari mới.",
      );
      return;
    }

    setIsExporting(true);
    setExportPercent(0);
    setExportMessage("");
    setVideoUrl(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }

    let stream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;

    try {
      await ensureFonts();
      const ttsBlobs = await ensureTTSCache();
      const mimeType = pickMimeType();
      if (!mimeType)
        throw new Error(
          "Trình duyệt hiện tại không hỗ trợ mã hóa MP4. Hãy dùng trình duyệt hỗ trợ MP4.",
        );

      const canvas = document.createElement("canvas");
      canvas.width = EXPORT_WIDTH;
      canvas.height = EXPORT_HEIGHT;
      if (typeof canvas.captureStream !== "function") {
        throw new Error("Trình duyệt không hỗ trợ ghi canvas thành video.");
      }
      stream = canvas.captureStream(30);

      const context = new AudioContext();
      audioContext = context;
      await context.resume();
      const audioDestination = context.createMediaStreamDestination();
      const audioBuffers = await Promise.all(
        ttsBlobs.map(async (blob, index) => {
          const buffer = await context.decodeAudioData(
            await blob.arrayBuffer(),
          );
          return { buffer, index };
        }),
      );
      const exportTimeline = buildTimeline(
        scenes,
        audioBuffers.map(({ buffer }) => buffer.duration),
      );
      stream.addTrack(audioDestination.stream.getAudioTracks()[0]);

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      const chunks: BlobPart[] = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      });
      const finished = new Promise<void>((resolve) => {
        recorder.addEventListener("stop", () => resolve(), { once: true });
      });

      drawFrame(canvas, scenes, exportTimeline, 0);
      recorder.start(250);
      audioBuffers.forEach(({ buffer, index }) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(audioDestination);
        source.start(context.currentTime + exportTimeline.starts[index] / 1000);
      });

      // Ghi theo thời gian thực: cần giữ tab ở phía trước trong lúc xuất.
      const runTime = exportTimeline.total + END_HOLD_MS;
      const startedAt = performance.now();
      let lastPercent = -1;
      await new Promise<void>((resolve) => {
        const render = (now: number) => {
          const elapsed = now - startedAt;
          drawFrame(
            canvas,
            scenes,
            exportTimeline,
            Math.min(elapsed, exportTimeline.total),
          );
          const percent = Math.min(100, Math.floor((elapsed / runTime) * 100));
          if (percent !== lastPercent) {
            lastPercent = percent;
            setExportPercent(percent);
          }
          if (elapsed < runTime) {
            window.requestAnimationFrame(render);
          } else {
            resolve();
          }
        };
        window.requestAnimationFrame(render);
      });

      recorder.stop();
      await finished;
      stream.getTracks().forEach((track) => track.stop());

      if (chunks.length === 0) {
        throw new Error("Trình duyệt không ghi được dữ liệu video.");
      }
      const actualMimeType = recorder.mimeType || mimeType;
      if (!actualMimeType.startsWith("video/mp4")) {
        throw new Error("Trình duyệt không tạo được video MP4. Video chưa được lưu.");
      }
      const extension = "mp4";
      const blob = new Blob(chunks, { type: actualMimeType.split(";")[0] });
      const url = URL.createObjectURL(blob);
      videoUrlRef.current = url;
      setVideoUrl(url);
      setVideoExtension(extension);
      setExportTimeline(exportTimeline);
      setExportMessage(
        `Video hoàn chỉnh ${extension.toUpperCase()} (${EXPORT_WIDTH}×${EXPORT_HEIGHT}) đã sẵn sàng.`,
      );
    } catch (error) {
      setExportMessage(
        error instanceof Error
          ? error.message
          : "Không thể xuất video trong trình duyệt.",
      );
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      if (audioContext && audioContext.state !== "closed") {
        await audioContext.close();
      }
      setIsExporting(false);
    }
  }, [ensureTTSCache, scenes]);

  useEffect(() => {
    if (!open || isGeneratingScenes || autoRenderScenesRef.current === scenes)
      return;
    autoRenderScenesRef.current = scenes;
    void renderVideo();
  }, [isGeneratingScenes, open, renderVideo, scenes]);

  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    },
    [],
  );

  const downloadVideo = () => {
    if (!videoUrl) return;
    const anchor = document.createElement("a");
    anchor.href = videoUrl;
    anchor.download = `gentest-video-giai-bai.${videoExtension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const seekToScene = (index: number) => {
    if (!videoRef.current || !exportTimeline || !videoUrl) return;
    videoRef.current.currentTime = exportTimeline.starts[index] / 1000;
    setActiveScene(index);
  };

  const handleVideoTimeUpdate = () => {
    if (!videoRef.current || !exportTimeline) return;
    const nextScene = locateScene(
      exportTimeline,
      videoRef.current.currentTime * 1000,
    );
    setActiveScene((current) => (current === nextScene ? current : nextScene));
  };

  const closeStudio = () => {
    onClose();
  };
  const displayedTimeline = exportTimeline ?? timeline;

  return (
    <dialog
      ref={dialogRef}
      className="solver-video-dialog"
      aria-labelledby="solver-video-title"
      onCancel={(event) => {
        event.preventDefault();
        closeStudio();
      }}
      onClose={closeStudio}
    >
      <div className="solver-video-studio">
        <header className="solver-video-heading">
          <div>
            <h2 id="solver-video-title">Video lời giải</h2>
            <p>
              {scenes.length} cảnh · dọc 9:16 · khoảng{" "}
              {Math.round(displayedTimeline.total / 1000)} giây · giọng VieNeu
            </p>
          </div>
          <button
            type="button"
            className="solver-video-icon-button"
            aria-label="Đóng trình tạo video"
            onClick={closeStudio}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="solver-video-layout">
          <section
            className="solver-video-stage"
            aria-label="Video lời giải hoàn chỉnh"
          >
            {videoUrl ? (
              <video
                ref={videoRef}
                className="solver-video-player"
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onTimeUpdate={handleVideoTimeUpdate}
              />
            ) : (
              <div
                className="solver-video-progress"
                role="status"
                aria-live="polite"
              >
                {(isGeneratingScenes || isExporting) && (
                  <span className="solver-video-spinner" aria-hidden="true" />
                )}
                <strong>
                  {isGeneratingScenes
                    ? "Đang tạo nội dung video…"
                    : isExporting
                      ? `Đang dựng video hoàn chỉnh… ${exportPercent}%`
                      : "Chưa thể tạo video"}
                </strong>
                {isExporting && (
                  <progress
                    value={exportPercent}
                    max={100}
                    aria-label="Tiến trình dựng video"
                  />
                )}
                {isExporting && (
                  <small>Giữ trang này mở trong khi dựng video.</small>
                )}
                {exportMessage && <span role="alert">{exportMessage}</span>}
              </div>
            )}
            <div className="solver-video-controls">
              {videoUrl && (
                <button type="button" onClick={downloadVideo}>
                  <Download size={16} aria-hidden="true" />
                  Tải video xuống
                </button>
              )}
              {!videoUrl &&
                !isGeneratingScenes &&
                !isExporting &&
                exportMessage && (
                  <button type="button" onClick={() => void renderVideo()}>
                    Thử tạo lại
                  </button>
                )}
            </div>
            {warning && (
              <p className="solver-video-message" role="alert">
                {warning}
              </p>
            )}
          </section>

          <aside className="solver-video-scenes" aria-label="Danh sách cảnh">
            {scenes.map((scene, index) => (
              <button
                type="button"
                key={`${scene.eyebrow}-${scene.title}-${index}`}
                className={index === activeScene ? "is-active" : ""}
                onClick={() => seekToScene(index)}
                disabled={!videoUrl}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{scene.eyebrow}</strong>
                  <small>{scene.title}</small>
                </div>
              </button>
            ))}
          </aside>
        </div>
      </div>
    </dialog>
  );
}
