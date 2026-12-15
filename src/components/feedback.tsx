import { createSignal, For, Show, type JSX } from "solid-js";
import { Portal } from "solid-js/web";

import { errorText, t } from "../lib/i18n.ts";
import { Icon } from "./icon.tsx";
import { Button, tap } from "./ui.tsx";

type Toast = { id: number; tone: "success" | "danger" | "info"; title: string; message?: string };
const [toast, setToast] = createSignal<Toast | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

/** A short message at the top of the screen. */
export function notify(tone: Toast["tone"], title: string, message?: string) {
  if (timer) clearTimeout(timer);
  setToast({ id: Date.now(), tone, title, message });
  timer = setTimeout(() => setToast(null), tone === "danger" ? 5000 : 3000);
}

/** Runs an action, then says whether it worked. Returns true on success. */
export async function run(action: () => Promise<unknown>, success?: string) {
  try {
    await action();
    if (success) notify("success", success);
    return true;
  } catch (error) {
    notify("danger", t("That didn't work"), errorText(error));
    return false;
  }
}

type Dialog = {
  title: string;
  message?: string;
  body?: () => JSX.Element;
  actions: Array<{ label: string; value: string; tone?: "primary" | "secondary" | "danger" }>;
  resolve: (value: string | null) => void;
};
const [dialog, setDialog] = createSignal<Dialog | null>(null);

function close(value: string | null) {
  const current = dialog();
  setDialog(null);
  current?.resolve(value);
}

/** Asks before an action. Resolves true when the user confirms. */
export function confirm(title: string, message: string, action: string, cancel: string, destructive = false) {
  return new Promise<boolean>((resolve) => {
    setDialog({
      title,
      message,
      actions: [
        { label: cancel, value: "cancel", tone: "secondary" },
        { label: action, value: "ok", tone: destructive ? "danger" : "primary" },
      ],
      resolve: (value) => resolve(value === "ok"),
    });
  });
}

/** Offers a choice of actions (an action sheet). Resolves with the chosen value, or null. */
export function choose(title: string, options: Array<{ label: string; value: string; destructive?: boolean }>, message?: string) {
  return new Promise<string | null>((resolve) => {
    setDialog({
      title,
      message,
      actions: [
        ...options.map((option) => ({ label: option.label, value: option.value, tone: option.destructive ? ("danger" as const) : ("secondary" as const) })),
        { label: t("Cancel"), value: "", tone: "secondary" as const },
      ],
      resolve: (value) => resolve(value || null),
    });
  });
}

export function FeedbackLayer() {
  return (
    <Portal>
      <Show when={toast()}>
        {(current) => (
          <div class="toast-wrap" role="status">
            <div class={`toast tone-${current().tone}`}>
              <Icon name={current().tone === "success" ? "success" : current().tone === "danger" ? "error" : "info"} />
              <div class="toast-text">
                <strong>{current().title}</strong>
                <Show when={current().message}><span>{current().message}</span></Show>
              </div>
            </div>
          </div>
        )}
      </Show>
      <Show when={dialog()}>
        {(current) => (
          <div class="overlay" onClick={(event) => { if (event.target === event.currentTarget) close(null); }}>
            <div class="sheet" role="dialog" aria-modal="true">
              <h3>{current().title}</h3>
              <Show when={current().message}><p class="muted">{current().message}</p></Show>
              {current().body?.()}
              <div class={current().actions.length > 2 ? "sheet-actions stacked" : "sheet-actions"}>
                <For each={current().actions}>
                  {(action) => <Button label={action.label} variant={action.tone ?? "secondary"} onClick={() => { tap(); close(action.value); }} />}
                </For>
              </div>
            </div>
          </div>
        )}
      </Show>
    </Portal>
  );
}

/** Copies text and says so. */
export async function copy(text: string, label?: string) {
  try {
    await navigator.clipboard.writeText(text);
    notify("success", label ?? t("Copied"));
  } catch {
    notify("danger", t("That didn't work"));
  }
}
