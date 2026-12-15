import { For, Show } from "solid-js";

import { confirm, run } from "../../components/feedback.tsx";
import { Async, Banner, Button, List, Page, Pill, Row, Section } from "../../components/ui.tsx";
import { dash } from "../../lib/api.ts";
import { useSessions } from "../../lib/data.ts";
import { relativeTime } from "../../lib/format.ts";
import { language, t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";
import type { AccountSession } from "../../lib/types.ts";

/** "Chrome on Windows" style label from a user agent. */
export function deviceLabel(agent: string | null | undefined, translate: (text: string) => string = (text) => text) {
  if (!agent) return translate("Unknown device");
  const app = /okhttp|CFNetwork|Expo|kmerhosting/i.test(agent) ? translate("KmerHosting app") : /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : translate("Browser");
  const os = /Android/.test(agent) ? "Android" : /iPhone|iPad|iOS/.test(agent) ? "iOS" : /Mac OS X|Macintosh/.test(agent) ? "macOS" : /Windows/.test(agent) ? "Windows" : /Linux/.test(agent) ? "Linux" : "";
  return os ? `${app} · ${os}` : app;
}

export default function Sessions() {
  const sessions = useSessions();
  const label = (agent: string | null | undefined) => deviceLabel(agent, (text) => t(text));

  const revoke = async (session: AccountSession) => {
    if (!(await confirm(t("Sign out this device?"), label(session.userAgent), t("Sign out"), t("Cancel"), true))) return;
    await run(async () => { await dash("/account/sessions/revoke", { sessionId: session.id }); await invalidate("sessions"); }, t("Device signed out"));
  };

  return (
    <Page title={t("Signed-in devices")} back onRefresh={() => sessions.refetch()}>
      <Banner title={t("Devices signed in to your account")} message={t("If you don't recognise a device, sign it out and change your password.")} />
      <Async query={sessions}>
        {(data) => {
          const list = () => data.sessions ?? [];
          const isCurrent = (session: AccountSession) => session.current || session.id === data.currentSessionId;
          return (
            <>
              <Section title={t("Sessions")}>
                <List>
                  <For each={list()}>
                    {(session) => (
                      <Row
                        icon={/Android|iPhone|iPad/.test(session.userAgent ?? "") ? "phone" : "desktop"}
                        title={label(session.userAgent)}
                        subtitle={`${session.ipAddress ?? ""}${session.ipAddress ? " · " : ""}${t("Active {time}", { time: relativeTime(session.lastSeenAt, language()) })}`}
                        right={<Show when={isCurrent(session)} fallback={<Button label={t("Sign out")} variant="ghost" compact block={false} onClick={() => revoke(session)} />}><Pill label={t("This device")} tone="success" /></Show>}
                      />
                    )}
                  </For>
                </List>
              </Section>
              <Show when={list().some((session) => !isCurrent(session))}>
                <Button
                  label={t("Sign out all other devices")}
                  variant="danger"
                  onClick={async () => {
                    if (!(await confirm(t("Sign out all other devices?"), t("Only this device stays signed in."), t("Sign out"), t("Cancel"), true))) return;
                    await run(async () => { await dash("/account/sessions/revoke-others"); await invalidate("sessions"); }, t("Other devices signed out"));
                  }}
                />
              </Show>
            </>
          );
        }}
      </Async>
    </Page>
  );
}
