import { useQueryClient } from "@tanstack/react-query";

import { useRun } from "@/components/feedback";
import { Banner, Button, ErrorView, List, Loading, Pill, Row, Screen, Section, confirm } from "@/components/ui";
import { keys, useSessions } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { AccountSession } from "@/lib/types";

/** "Chrome on Windows" style label from a user agent. */
function deviceLabel(agent: string | null, t: (text: string) => string) {
  if (!agent) return t("Unknown device");
  const app = /okhttp|CFNetwork|Expo|kmerhosting/i.test(agent) ? t("KmerHosting app") : /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : t("Browser");
  const os = /Android/.test(agent) ? "Android" : /iPhone|iPad|iOS/.test(agent) ? "iOS" : /Mac OS X|Macintosh/.test(agent) ? "macOS" : /Windows/.test(agent) ? "Windows" : /Linux/.test(agent) ? "Linux" : "";
  return os ? `${app} · ${os}` : app;
}

export default function Sessions() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const run = useRun();
  const sessions = useSessions();

  if (sessions.isPending) return <Loading />;
  if (sessions.error) return <ErrorView error={sessions.error} onRetry={() => sessions.refetch()} />;
  const list = sessions.data.sessions ?? [];
  const others = list.filter((session) => !session.current && session.id !== sessions.data.currentSessionId);

  const revoke = async (session: AccountSession) => {
    if (!(await confirm(t("Sign out this device?"), deviceLabel(session.userAgent, t), t("Sign out"), t("Cancel"), true))) return;
    await run(async () => { await dash("/account/sessions/revoke", { sessionId: session.id }); await client.invalidateQueries({ queryKey: keys.sessions }); }, t("Device signed out"));
  };

  return (
    <Screen refreshing={sessions.isRefetching} onRefresh={() => sessions.refetch()}>
      <Banner title={t("Devices signed in to your account")} message={t("If you don't recognise a device, sign it out and change your password.")} />
      <Section title={t("Sessions")}>
        <List>
          {list.map((session) => {
            const current = session.current || session.id === sessions.data.currentSessionId;
            return (
              <Row
                key={session.id}
                icon={/Android|iPhone|iPad/.test(session.userAgent ?? "") ? "phone-portrait-outline" : "desktop-outline"}
                title={deviceLabel(session.userAgent, t)}
                subtitle={`${session.ipAddress ?? ""}${session.ipAddress ? " · " : ""}${t("Active {time}", { time: relativeTime(session.lastSeenAt, language) })}`}
                right={current ? <Pill label={t("This device")} tone="success" /> : <Button label={t("Sign out")} variant="ghost" compact onPress={() => revoke(session)} />}
              />
            );
          })}
        </List>
      </Section>
      {others.length ? (
        <Button
          label={t("Sign out all other devices")}
          variant="danger"
          onPress={async () => {
            if (!(await confirm(t("Sign out all other devices?"), t("Only this device stays signed in."), t("Sign out"), t("Cancel"), true))) return;
            await run(async () => { await dash("/account/sessions/revoke-others"); await client.invalidateQueries({ queryKey: keys.sessions }); }, t("Other devices signed out"));
          }}
        />
      ) : null}
    </Screen>
  );
}
