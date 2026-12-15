import "@xterm/xterm/css/xterm.css";

import { useParams } from "@solidjs/router";
import { Channel, invoke } from "@tauri-apps/api/core";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XTerm } from "@xterm/xterm";
import { createSignal, For, onCleanup, onMount, Show } from "solid-js";

import { copy } from "../../components/feedback.tsx";
import { Icon } from "../../components/icon.tsx";
import { Button, Page, tap } from "../../components/ui.tsx";
import { call } from "../../lib/api.ts";
import { errorText, t } from "../../lib/i18n.ts";
import { bufferText, extraKeys, inputChunks, terminalFont, terminalTheme } from "../../lib/terminal.ts";

type TerminalEvent = { type: "open" } | { type: "output"; data: string } | { type: "closed" } | { type: "error"; message: string };
type State = "connecting" | "open" | "closed" | "error";

export default function Terminal() {
  const params = useParams<{ id: string }>();
  const [state, setState] = createSignal<State>("connecting");
  const [error, setError] = createSignal<string | null>(null);
  let host!: HTMLDivElement;
  let term: XTerm | undefined;
  let fit: FitAddon | undefined;
  let session: number | null = null;
  let observer: ResizeObserver | undefined;

  const send = (data: string) => {
    if (session == null || state() !== "open") return;
    const id = session;
    for (const chunk of inputChunks(data)) void invoke("terminal_send", { id, data: chunk }).catch(() => {});
  };

  const resize = () => {
    if (!term || !fit) return;
    try {
      fit.fit();
    } catch {
      return;
    }
    if (session != null && state() === "open") void invoke("terminal_resize", { id: session, cols: term.cols, rows: term.rows }).catch(() => {});
  };

  const close = () => {
    if (session != null) void invoke("terminal_close", { id: session }).catch(() => {});
    session = null;
  };

  const connect = async () => {
    close();
    setState("connecting");
    setError(null);
    const channel = new Channel<TerminalEvent>();
    let mine: number | null = null;
    channel.onmessage = (event) => {
      if (mine !== null && session !== mine) return;
      if (event.type === "open") {
        setState("open");
        resize();
        term?.focus();
      } else if (event.type === "output") term?.write(event.data);
      else if (event.type === "closed") {
        setState((current) => (current === "error" ? current : "closed"));
        term?.write(`\r\n\x1b[90m[${t("session closed")}]\x1b[0m\r\n`);
      } else if (event.type === "error") {
        setState("error");
        setError(event.message);
      }
    };
    try {
      mine = await call<number>("terminal_open", { instanceId: params.id, onEvent: channel });
      session = mine;
    } catch (cause) {
      setState("error");
      setError(errorText(cause));
    }
  };

  onMount(() => {
    term = new XTerm({
      cursorBlink: true,
      fontFamily: terminalFont.family,
      fontSize: 13,
      lineHeight: terminalFont.lineHeight,
      theme: terminalTheme,
      scrollback: 5000,
      allowProposedApi: false,
    });
    fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    term.onData(send);
    observer = new ResizeObserver(() => resize());
    observer.observe(host);
    resize();
    void connect();
  });

  onCleanup(() => {
    observer?.disconnect();
    close();
    term?.dispose();
  });

  const press = (data: string) => {
    tap();
    send(data);
    term?.focus();
  };

  return (
    <Page
      title={t("Terminal")}
      back
      flush
      class="terminal-page"
      actions={<button class="icon-button" aria-label={t("Copy the output")} onClick={() => term && void copy(bufferText(term.buffer.active))}><Icon name="copy" /></button>}
    >
      <div class="terminal-host" ref={host} />
      <Show when={state() !== "open"}>
        <div class="terminal-overlay">
          <span>{state() === "connecting" ? t("Connecting to the server…") : state() === "closed" ? t("The terminal session ended.") : t(error() || "Unable to open the terminal.")}</span>
          <Show when={state() === "closed" || state() === "error"}><Button compact block={false} label={t("Reconnect")} onClick={connect} /></Show>
        </div>
      </Show>
      <div class="terminal-keys">
        <For each={extraKeys}>{(key) => <button class="terminal-key" onPointerDown={(event) => event.preventDefault()} onClick={() => press(key.data)}>{key.label}</button>}</For>
      </div>
    </Page>
  );
}
