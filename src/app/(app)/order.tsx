import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Text } from "react-native";

import { useToast } from "@/components/feedback";
import { List, Row, Screen, Section } from "@/components/ui";
import { config } from "@/config";
import { lxcWebUrl } from "@/lib/lxc";
import { useI18n } from "@/lib/i18n";
import { font, useColors } from "@/theme";

// What a customer can order today. KVM servers are out of stock, so they are not offered.
export default function Order() {
  const router = useRouter();
  const colors = useColors();
  const { t } = useI18n();
  const notify = useToast();
  const web = (path: string) => () => { void WebBrowser.openBrowserAsync(`${config.dashUrl}${path}`); };

  return (
    <Screen>
      <Section title={t("Quick start")}>
        <List>
          <Row icon="search-outline" title={t("Find a domain")} subtitle={t("Check availability and prices")} onPress={() => router.push("/domain/search")} />
          <Row
            icon="cube-outline"
            title={t("LXC server")}
            subtitle={t("Deploy a container in a few seconds")}
            onPress={async () => {
              try { await WebBrowser.openBrowserAsync(await lxcWebUrl("/deploy")); } catch (error) { notify("danger", t("That didn't work"), error instanceof Error ? t(error.message) : undefined); }
            }}
          />
        </List>
      </Section>
      <Section title={t("On the web dashboard")}>
        <List>
          <Row icon="globe-outline" title={t("Domain registration")} subtitle={t("Register or transfer a domain")} onPress={web("/domains?order=1")} />
          <Row icon="server-outline" title={t("Shared hosting")} subtitle={t("cPanel or DirectAdmin")} onPress={web("/shared-hosting?order=1")} />
          <Row icon="people-outline" title={t("Reseller hosting")} subtitle={t("Host your own customers")} onPress={web("/reseller-hosting?order=1")} />
          <Row icon="mail-outline" title={t("Email hosting")} subtitle={t("Professional mailboxes on your domain")} onPress={web("/email-hosting?order=1")} />
        </List>
      </Section>
      <Text style={[font.small, { color: colors.textMuted }]}>{t("Orders are paid from your account credit. Sign in on the web dashboard with the same account if it asks.")}</Text>
    </Screen>
  );
}
