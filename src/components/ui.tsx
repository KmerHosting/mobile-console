import { useNavigate } from "@solidjs/router";
import { children as resolveChildren, createSignal, For, Show, splitProps, type JSX, type ParentProps } from "solid-js";
import { Portal } from "solid-js/web";

import { errorText, t } from "../lib/i18n.ts";
import type { IconName } from "../lib/icons.ts";
import type { Tone } from "../lib/services.ts";
import { Icon } from "./icon.tsx";

export type { IconName };

export function tap() {
  try {
    navigator.vibrate?.(8);
  } catch {
    // No vibration on this device.
  }
}

/** A page with a top bar (title, back, actions) and a scrolling body. */
export function Page(props: ParentProps<{ title?: string; back?: boolean; actions?: JSX.Element; onRefresh?: () => void | Promise<unknown>; refreshing?: boolean; flush?: boolean; class?: string }>) {
  const navigate = useNavigate();
  const [spinning, setSpinning] = createSignal(false);
  const refresh = async () => {
    if (!props.onRefresh) return;
    tap();
    setSpinning(true);
    try {
      await props.onRefresh();
    } finally {
      setSpinning(false);
    }
  };
  return (
    <div class={`page ${props.class ?? ""}`}>
      <Show when={props.title || props.back}>
        <header class="topbar">
          <Show when={props.back}>
            <button class="icon-button" aria-label={t("Back")} onClick={() => (history.length > 1 ? history.back() : navigate("/", { replace: true }))}>
              <Icon name="arrow-left" />
            </button>
          </Show>
          <h1 class="topbar-title">{props.title}</h1>
          <div class="topbar-actions">
            {props.actions}
            <Show when={props.onRefresh}>
              <button class="icon-button" aria-label={t("Refresh")} onClick={() => void refresh()}>
                <Icon name="refresh" class={spinning() || props.refreshing ? "spin" : ""} />
              </button>
            </Show>
          </div>
        </header>
      </Show>
      <main class={props.flush ? "page-body flush" : "page-body"}>{props.children}</main>
    </div>
  );
}

export function Title(props: ParentProps<{ subtitle?: JSX.Element }>) {
  return (
    <div class="title-block">
      <h2 class="title">{props.children}</h2>
      <Show when={props.subtitle}><p class="muted">{props.subtitle}</p></Show>
    </div>
  );
}

export function Card(props: ParentProps<{ onClick?: () => void; class?: string; style?: JSX.CSSProperties }>) {
  return (
    <Show when={props.onClick} fallback={<div class={`card ${props.class ?? ""}`} style={props.style}>{props.children}</div>}>
      <button class={`card pressable ${props.class ?? ""}`} style={props.style} onClick={() => { tap(); props.onClick?.(); }}>{props.children}</button>
    </Show>
  );
}

export function Section(props: ParentProps<{ title?: string; action?: JSX.Element }>) {
  return (
    <section class="section">
      <Show when={props.title || props.action}>
        <div class="section-header">
          <span class="section-title">{props.title}</span>
          {props.action}
        </div>
      </Show>
      {props.children}
    </section>
  );
}

/** A grouped list, like a settings table. */
export function List(props: ParentProps) {
  return <div class="list">{props.children}</div>;
}

export function toneClass(tone: Tone | undefined) {
  return `tone-${tone ?? "info"}`;
}

export function Row(props: {
  icon?: IconName;
  iconTone?: Tone;
  title: JSX.Element;
  subtitle?: JSX.Element;
  right?: JSX.Element;
  onClick?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  wrap?: boolean;
}) {
  const body = () => (
    <>
      <Show when={props.icon}>
        <span class={`row-icon ${props.destructive ? "tone-danger" : toneClass(props.iconTone)}`}><Icon name={props.icon!} size={18} /></span>
      </Show>
      <span class="row-text">
        <span class={`row-title ${props.wrap ? "wrap" : ""} ${props.destructive ? "danger" : ""}`}>{props.title}</span>
        <Show when={props.subtitle != null && props.subtitle !== ""}><span class="row-subtitle">{props.subtitle}</span></Show>
      </span>
      {props.right}
      <Show when={props.onClick && props.chevron !== false}><Icon name="chevron" size={16} class="chevron" /></Show>
    </>
  );
  return (
    <Show when={props.onClick && !props.disabled} fallback={<div class={`row ${props.disabled ? "disabled" : ""}`}>{body()}</div>}>
      <button class="row pressable" onClick={() => { tap(); props.onClick?.(); }}>{body()}</button>
    </Show>
  );
}

export function KeyValue(props: { label: string; value: JSX.Element; mono?: boolean; onCopy?: () => void }) {
  return (
    <div class={`kv ${props.onCopy ? "pressable" : ""}`} onClick={() => props.onCopy?.()}>
      <span class="kv-label">{props.label}</span>
      <span class={`kv-value ${props.mono ? "mono" : ""}`}>
        {props.value}
        <Show when={props.onCopy}><Icon name="copy" size={14} class="muted" /></Show>
      </span>
    </div>
  );
}

export function Spinner(props: { size?: number }) {
  return <span class="spinner" style={{ width: `${props.size ?? 18}px`, height: `${props.size ?? 18}px` }} />;
}

export function Button(props: {
  label: string;
  onClick: () => unknown;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  icon?: IconName;
  leading?: JSX.Element;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  block?: boolean;
  type?: "button" | "submit";
}) {
  const [busy, setBusy] = createSignal(false);
  const loading = () => props.loading || busy();
  const press = async () => {
    tap();
    const result = props.onClick();
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setBusy(true);
      try {
        await result;
      } catch {
        // The caller reports its own errors.
      } finally {
        setBusy(false);
      }
    }
  };
  return (
    <button
      type={props.type ?? "button"}
      class={`button ${props.variant ?? "primary"} ${props.compact ? "compact" : ""} ${props.block === false ? "" : "block"}`}
      disabled={props.disabled || loading()}
      onClick={() => void press()}
    >
      <Show when={!loading()} fallback={<Spinner size={16} />}>
        {props.leading}
        <Show when={props.icon}><Icon name={props.icon!} size={18} /></Show>
      </Show>
      <span>{props.label}</span>
    </button>
  );
}

export function Pill(props: { label: string; tone?: Tone }) {
  return (
    <span class={`pill ${toneClass(props.tone ?? "neutral")}`}>
      <span class="dot" />
      {props.label}
    </span>
  );
}

export function Field(props: JSX.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string | null; secure?: boolean; multiline?: boolean; onValue?: (value: string) => void; rows?: number }) {
  const [local, input] = splitProps(props, ["label", "hint", "error", "secure", "multiline", "onValue", "rows", "class"]);
  const [hidden, setHidden] = createSignal(true);
  return (
    <label class="field">
      <Show when={local.label}><span class="field-label">{local.label}</span></Show>
      <span class={`field-box ${local.error ? "invalid" : ""}`}>
        <Show
          when={local.multiline}
          fallback={
            <input
              {...input}
              type={local.secure ? (hidden() ? "password" : "text") : input.type ?? "text"}
              autocapitalize={local.secure ? "off" : input.autocapitalize}
              onInput={(event) => local.onValue?.(event.currentTarget.value)}
            />
          }
        >
          <textarea
            rows={local.rows ?? 4}
            value={String(input.value ?? "")}
            placeholder={input.placeholder}
            maxLength={input.maxLength}
            onInput={(event) => local.onValue?.(event.currentTarget.value)}
          />
        </Show>
        <Show when={local.secure}>
          <button type="button" class="icon-button small" aria-label={t("Show or hide")} onClick={() => setHidden((value) => !value)}>
            <Icon name={hidden() ? "eye" : "eye-off"} size={18} />
          </button>
        </Show>
      </span>
      <Show when={local.error} fallback={<Show when={local.hint}><span class="field-hint">{local.hint}</span></Show>}>
        <span class="field-error">{local.error}</span>
      </Show>
    </label>
  );
}

export function Select<T extends string>(props: { label?: string; value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <label class="field">
      <Show when={props.label}><span class="field-label">{props.label}</span></Show>
      <span class="field-box">
        <select value={props.value} onChange={(event) => props.onChange(event.currentTarget.value as T)}>
          <For each={props.options}>{(option) => <option value={option.value}>{option.label}</option>}</For>
        </select>
      </span>
    </label>
  );
}

export function Segmented<T extends string>(props: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div class="segmented" role="tablist">
      <For each={props.options}>
        {(option) => (
          <button role="tab" aria-selected={option.value === props.value} class={option.value === props.value ? "segment active" : "segment"} onClick={() => { tap(); props.onChange(option.value); }}>
            {option.label}
          </button>
        )}
      </For>
    </div>
  );
}

export function Switch(props: { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button role="switch" aria-checked={props.checked} disabled={props.disabled} class={props.checked ? "switch on" : "switch"} onClick={() => props.onChange(!props.checked)}>
      <span class="knob" />
    </button>
  );
}

export function ToggleRow(props: { title: string; subtitle?: string; value: boolean; onChange: (value: boolean) => void | Promise<unknown>; disabled?: boolean; icon?: IconName }) {
  const [pending, setPending] = createSignal<boolean | null>(null);
  const change = async (next: boolean) => {
    tap();
    setPending(next);
    try {
      await props.onChange(next);
    } finally {
      setPending(null);
    }
  };
  return (
    <Row
      icon={props.icon}
      title={props.title}
      subtitle={props.subtitle}
      disabled={props.disabled}
      right={<Show when={pending() === null} fallback={<Spinner />}><Switch checked={props.value} disabled={props.disabled} onChange={(next) => void change(next)} /></Show>}
    />
  );
}

export function Progress(props: { value: number | null; tone?: Tone }) {
  const ratio = () => (props.value == null ? 0 : Math.max(0, Math.min(1, props.value)));
  const tone = () => (ratio() > 0.9 ? "danger" : ratio() > 0.75 ? "warning" : props.tone ?? "info");
  return (
    <div class="progress"><div class={`progress-fill ${toneClass(tone())}`} style={{ width: `${ratio() * 100}%` }} /></div>
  );
}

export function Meter(props: { label: string; used: string; total: string; value: number | null }) {
  return (
    <div class="meter">
      <div class="section-header"><span class="muted small">{props.label}</span><span class="small strong">{props.used} / {props.total}</span></div>
      <Progress value={props.value} />
    </div>
  );
}

export function Stat(props: { label: string; value: string; icon: IconName; tone?: Tone; onClick?: () => void }) {
  return (
    <Card onClick={props.onClick} class="stat">
      <span class={`row-icon ${toneClass(props.tone)}`}><Icon name={props.icon} size={18} /></span>
      <span class="stat-value">{props.value}</span>
      <span class="muted small">{props.label}</span>
    </Card>
  );
}

export function Banner(props: { tone?: Tone; title: string; message?: string; action?: JSX.Element }) {
  const icon = (): IconName => (props.tone === "danger" ? "error" : props.tone === "warning" ? "alert" : props.tone === "success" ? "success" : "info");
  return (
    <div class={`banner ${toneClass(props.tone ?? "info")}`}>
      <Icon name={icon()} />
      <div class="banner-text">
        <strong>{props.title}</strong>
        <Show when={props.message}><span>{props.message}</span></Show>
        {props.action}
      </div>
    </div>
  );
}

export function Loading(props: { label?: string }) {
  return (
    <div class="center">
      <Spinner size={24} />
      <Show when={props.label}><span class="muted small">{props.label}</span></Show>
    </div>
  );
}

export function Empty(props: { icon?: IconName; title: string; message?: string; action?: JSX.Element }) {
  return (
    <div class="center empty">
      <span class="empty-icon"><Icon name={props.icon ?? "folder-open"} size={28} /></span>
      <strong>{props.title}</strong>
      <Show when={props.message}><span class="muted small">{props.message}</span></Show>
      {props.action}
    </div>
  );
}

export function ErrorView(props: { error: unknown; onRetry?: () => void }) {
  return (
    <Empty
      icon="cloud-offline"
      title={t("Unable to load this page")}
      message={errorText(props.error)}
      action={props.onRetry ? <Button label={t("Try again")} variant="secondary" compact block={false} onClick={props.onRetry} /> : undefined}
    />
  );
}

/** Shows loading, then an error, then the children with the data. */
export function Async<T>(props: { query: { data: () => T | undefined; error: () => unknown; pending: () => boolean; refetch: () => Promise<void> }; children: (data: T) => JSX.Element; loading?: string }) {
  return (
    <Show when={props.query.data() !== undefined} fallback={
      <Show when={!props.query.pending() && props.query.error()} fallback={<Loading label={props.loading} />}>
        <ErrorView error={props.query.error()} onRetry={() => void props.query.refetch()} />
      </Show>
    }>
      {props.children(props.query.data() as T)}
    </Show>
  );
}

export function Inline(props: ParentProps<{ wrap?: boolean; gap?: number; between?: boolean }>) {
  return <div class={`inline ${props.wrap ? "wrap" : ""} ${props.between ? "between" : ""}`} style={props.gap ? { gap: `${props.gap}px` } : undefined}>{props.children}</div>;
}

export function Gap(props: { size?: number }) {
  return <div style={{ height: `${props.size ?? 16}px` }} />;
}

/** Resolves children once, for wrappers that need the list. */
export { resolveChildren };

/** A bottom sheet for a short form, closed by its backdrop or its own buttons. */
export function Sheet(props: ParentProps<{ open: boolean; onClose: () => void; title?: string }>) {
  return (
    <Show when={props.open}>
      <Portal>
        <div class="overlay" onClick={(event) => { if (event.target === event.currentTarget) props.onClose(); }}>
          <div class="sheet tall" role="dialog" aria-modal="true">
            <div class="sheet-header">
              <strong class="card-title">{props.title}</strong>
              <button type="button" class="icon-button" aria-label={t("Close")} onClick={() => props.onClose()}><Icon name="close" /></button>
            </div>
            {props.children}
          </div>
        </div>
      </Portal>
    </Show>
  );
}
