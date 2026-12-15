// Terminal helpers taken from the LXC portal (lxc-hosting-rust): theme, input chunks and copy.
// They read xterm.js buffers through a minimal structural type, so they can be tested
// without a browser.

export const terminalTheme = {
  background: "#262626",
  foreground: "#f7f7f7",
  cursor: "#f7f7f7",
  cursorAccent: "#262626",
  selectionBackground: "#666666",
  black: "#262626",
  brightBlack: "#666666",
  green: "#0e8420",
  brightGreen: "#4caf50",
  blue: "#0066cc",
  brightBlue: "#4c9aff",
};

export type TerminalTheme = typeof terminalTheme;

export const lightTerminalTheme: TerminalTheme = {
  background: "#ffffff",
  foreground: "#161616",
  cursor: "#161616",
  cursorAccent: "#ffffff",
  selectionBackground: "#c6c6c6",
  black: "#161616",
  brightBlack: "#6f6f6f",
  green: "#0e6027",
  brightGreen: "#198038",
  blue: "#0043ce",
  brightBlue: "#0f62fe",
};

// The same monospace font as the rest of the portal (the stylesheet applies it to xterm).
export const terminalFont = { family: "'Roboto Mono', ui-monospace, Consolas, monospace", size: 14, lineHeight: 1.2 };

/** Splits typed or pasted input into messages small enough for the terminal gateway. */
export function inputChunks(data: string, size = 2048): string[] {
  const chunks: string[] = [];
  for (let start = 0; start < data.length; ) {
    let end = Math.min(data.length, start + size);
    // Never cut an emoji (a surrogate pair) in half.
    const last = data.charCodeAt(end - 1);
    if (end < data.length && last >= 0xd800 && last <= 0xdbff) end += 1;
    chunks.push(data.slice(start, end));
    start = end;
  }
  return chunks;
}

type Cell = {
  getChars(): string;
  getWidth(): number;
  getFgColor(): number;
  getBgColor(): number;
  isFgRGB(): boolean;
  isFgPalette(): boolean;
  isBgRGB(): boolean;
  isBgPalette(): boolean;
  isBold(): number;
  isItalic(): number;
  isDim(): number;
  isInverse(): number;
};

type Line = {
  length: number;
  isWrapped?: boolean;
  translateToString(trimRight?: boolean): string;
  getCell(x: number): Cell | undefined;
};

export type TerminalBuffer = {
  length: number;
  viewportY: number;
  getLine(y: number): Line | undefined;
};

/** Every line of the buffer (scrollback included), without trailing blank lines. */
export function bufferText(buffer: TerminalBuffer): string {
  const lines: string[] = [];
  for (let y = 0; y < buffer.length; y++) {
    const line = buffer.getLine(y);
    // A long line wrapped by the screen width is one line again when copied.
    const text = line?.translateToString(!buffer.getLine(y + 1)?.isWrapped) ?? "";
    if (line?.isWrapped && lines.length) lines[lines.length - 1] += text;
    else lines.push(text);
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join("\n");
}

/** Keys that a phone keyboard lacks, sent as raw terminal input. */
export const extraKeys: Array<{ label: string; data: string }> = [
  { label: "Esc", data: "\u001b" },
  { label: "Tab", data: "\t" },
  { label: "Ctrl+C", data: "\u0003" },
  { label: "Ctrl+D", data: "\u0004" },
  { label: "Ctrl+Z", data: "\u001a" },
  { label: "Ctrl+L", data: "\u000c" },
  { label: "←", data: "\u001b[D" },
  { label: "↑", data: "\u001b[A" },
  { label: "↓", data: "\u001b[B" },
  { label: "→", data: "\u001b[C" },
  { label: "|", data: "|" },
  { label: "~", data: "~" },
  { label: "/", data: "/" },
  { label: "-", data: "-" },
];
