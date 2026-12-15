import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, For, Show } from "solid-js";

import { run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Banner, Button, Card, Empty, List, Page, Row } from "../../components/ui.tsx";
import { lxcWebUrl } from "../../lib/api.ts";
import { useLxcInstances } from "../../lib/data.ts";
import { t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { sameName, statusTone } from "../../lib/services.ts";

export default function LxcList() {
  const navigate = useNavigate();
  const [params] = useSearchParams<{ name?: string }>();
  const instances = useLxcInstances();
  let opened = false;

  // Opened from a service in the account list: go straight to that server.
  createEffect(() => {
    const name = params.name;
    const list = instances.data();
    if (opened || !name || !list) return;
    const match = list.find((instance) => sameName(instance.hostname, name));
    if (match) {
      opened = true;
      navigate(`/lxc/${encodeURIComponent(match.id)}`, { replace: true });
    }
  });

  const openWeb = (path: string) => run(async () => openExternal(await lxcWebUrl(path)));

  return (
    <Page title={t("LXC servers")} back onRefresh={() => instances.refetch()}>
      <Async query={instances}>
        {(list) => (
          <Show when={list.length} fallback={<Card><Empty icon="server" title={t("No LXC server yet")} message={t("Deploy a Linux server in a minute, billed from your account credit.")} /></Card>}>
            <List>
              <For each={list}>
                {(instance) => (
                  <Row
                    icon="server"
                    iconTone={statusTone(instance.status) === "danger" ? "danger" : "info"}
                    title={instance.hostname}
                    subtitle={[instance.planName, instance.ipv4, instance.region].filter(Boolean).join(" · ")}
                    right={<StatusPill status={instance.status} />}
                    onClick={() => navigate(`/lxc/${encodeURIComponent(instance.id)}`)}
                  />
                )}
              </For>
            </List>
          </Show>
        )}
      </Async>
      <Banner tone="info" title={t("Deploy a new server")} message={t("Choose a plan and a Linux distribution on the VPS portal, already signed in.")} action={<Button compact block={false} variant="ghost" label={t("Deploy a server")} onClick={() => openWeb("/deploy")} />} />
    </Page>
  );
}
