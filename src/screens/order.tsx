import { useNavigate } from "@solidjs/router";

import { run } from "../components/feedback.tsx";
import { List, Page, Row, Section } from "../components/ui.tsx";
import { lxcWebUrl } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { openExternal } from "../lib/open.ts";

// What a customer can order today. KVM servers are out of stock, so they are not offered.
export default function Order() {
  const navigate = useNavigate();
  const web = (path: string) => () => void openExternal(`https://dash.kmerhosting.com${path}`);

  return (
    <Page title={t("Order a service")} back>
      <Section title={t("Quick start")}>
        <List>
          <Row icon="search" title={t("Find a domain")} subtitle={t("Check availability and prices")} onClick={() => navigate("/domain/search")} />
          <Row icon="cube" title={t("LXC server")} subtitle={t("Deploy a container in a few seconds")} onClick={() => void run(async () => openExternal(await lxcWebUrl("/deploy")))} />
        </List>
      </Section>
      <Section title={t("On the web dashboard")}>
        <List>
          <Row icon="globe" title={t("Domain registration")} subtitle={t("Register or transfer a domain")} onClick={web("/domains?order=1")} />
          <Row icon="server" title={t("Shared hosting")} subtitle={t("cPanel or DirectAdmin")} onClick={web("/shared-hosting?order=1")} />
          <Row icon="people" title={t("Reseller hosting")} subtitle={t("Host your own customers")} onClick={web("/reseller-hosting?order=1")} />
          <Row icon="mail" title={t("Email hosting")} subtitle={t("Professional mailboxes on your domain")} onClick={web("/email-hosting?order=1")} />
        </List>
      </Section>
      <p class="faint small">{t("Orders are paid from your account credit. Sign in on the web dashboard with the same account if it asks.")}</p>
    </Page>
  );
}
