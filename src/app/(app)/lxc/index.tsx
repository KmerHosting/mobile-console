import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef } from "react";

import { useRun } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Banner, Button, Card, Empty, List, Loading, Row, Screen } from "@/components/ui";
import { useLxcInstances } from "@/hooks/queries";
import { useI18n } from "@/lib/i18n";
import { lxcWebUrl } from "@/lib/lxc";
import { sameName, statusTone } from "@/lib/services";

export default function LxcList() {
  const router = useRouter();
  const { t } = useI18n();
  const run = useRun();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const instances = useLxcInstances();
  const opened = useRef(false);

  // Opened from a service in the account list: go straight to that server.
  useEffect(() => {
    if (opened.current || !name || !instances.data) return;
    const match = instances.data.find((instance) => sameName(instance.hostname, name));
    if (match) {
      opened.current = true;
      router.replace(`/lxc/${encodeURIComponent(match.id)}`);
    }
  }, [name, instances.data, router]);

  const openWeb = (path: string) => run(async () => WebBrowser.openBrowserAsync(await lxcWebUrl(path)));

  return (
    <Screen refreshing={instances.isRefetching} onRefresh={() => void instances.refetch()}>
      {instances.isPending ? <Loading label={t("Opening your servers…")} /> : instances.isError ? (
        <Card>
          <Empty
            icon="cloud-offline-outline"
            title={t("Your servers couldn't be loaded")}
            message={instances.error instanceof Error ? t(instances.error.message) : undefined}
            action={<Button label={t("Try again")} variant="secondary" onPress={() => instances.refetch()} />}
          />
        </Card>
      ) : instances.data.length ? (
        <List>
          {instances.data.map((instance) => (
            <Row
              key={instance.id}
              icon="server-outline"
              iconTone={statusTone(instance.status) === "danger" ? "danger" : "info"}
              title={instance.hostname}
              subtitle={[instance.planName, instance.ipv4, instance.region].filter(Boolean).join(" · ")}
              right={<StatusPill status={instance.status} />}
              onPress={() => router.push(`/lxc/${encodeURIComponent(instance.id)}`)}
            />
          ))}
        </List>
      ) : (
        <Card><Empty icon="server-outline" title={t("No LXC server yet")} message={t("Deploy a Linux server in a minute, billed from your account credit.")} /></Card>
      )}
      <Banner tone="info" title={t("Deploy a new server")} message={t("Choose a plan and a Linux distribution on the VPS portal, already signed in.")} action={<Button compact variant="ghost" label={t("Deploy a server")} onPress={() => openWeb("/deploy")} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} />} />
    </Screen>
  );
}
