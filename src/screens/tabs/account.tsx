import { getVersion } from "@tauri-apps/api/app";
import { useNavigate } from "@solidjs/router";
import { createResource, Show } from "solid-js";

import { confirm } from "../../components/feedback.tsx";
import { Card, List, Page, Row, Section, Segmented, Title } from "../../components/ui.tsx";
import { auth, signOut } from "../../lib/auth.ts";
import { useSummary } from "../../lib/data.ts";
import { initials } from "../../lib/format.ts";
import { language, setLanguage, t, type Language } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";

export default function Account() {
  const navigate = useNavigate();
  const summary = useSummary();
  const profile = () => summary.data()?.profile;
  const provider = () => auth().provider || "email";
  const [version] = createResource(() => getVersion().catch(() => ""));

  const leave = async () => {
    if (await confirm(t("Sign out?"), t("You'll need to sign in again to manage your services."), t("Sign out"), t("Cancel"), true)) await signOut();
  };

  return (
    <Page onRefresh={() => summary.refetch()}>
      <Title>{t("Account")}</Title>
      <Card class="profile-card" onClick={() => navigate("/profile")}>
        <span class="avatar large">{initials(profile()?.fullName || auth().name)}</span>
        <span class="grow stack-tight">
          <strong class="ellipsis">{profile()?.fullName || auth().name || "—"}</strong>
          <span class="muted small ellipsis">{profile()?.email || auth().email}</span>
          <Show when={profile()?.customerId}><span class="faint small">{t("Customer ID")} {profile()!.customerId}</span></Show>
        </span>
      </Card>

      <Section title={t("Security")}>
        <List>
          <Row icon="person" title={t("Profile")} subtitle={t("Name, phone and address")} onClick={() => navigate("/profile")} />
          <Row icon="phone" title={t("Signed-in devices")} subtitle={t("See and sign out other sessions")} onClick={() => navigate("/sessions")} />
          <Row icon="key" title={t("Sign-in method")} subtitle={provider() === "google" ? "Google" : provider() === "github" ? "GitHub" : t("Email and password")} />
        </List>
      </Section>

      <Section title={t("Language")}>
        <Segmented<Language> value={language()} onChange={setLanguage} options={[{ value: "fr", label: "Français" }, { value: "en", label: "English" }]} />
      </Section>

      <Section title={t("More")}>
        <List>
          <Row icon="notification" title={t("Notifications")} onClick={() => navigate("/notifications")} />
          <Row icon="desktop" title={t("Open the web dashboard")} subtitle="dash.kmerhosting.com" onClick={() => void openExternal("https://dash.kmerhosting.com")} />
          <Row icon="document-lock" title={t("Terms and privacy")} onClick={() => void openExternal("https://kmerhosting.com/legal/privacy")} />
          <Row icon="logout" title={t("Sign out")} destructive onClick={() => void leave()} chevron={false} />
        </List>
      </Section>
      <p class="faint small center-text">KmerHosting {version() ?? ""}</p>
    </Page>
  );
}
