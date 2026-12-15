import { createEffect, createSignal, For, Show } from "solid-js";

import { run } from "../../components/feedback.tsx";
import { Button, ErrorView, Field, Loading, Page, Section } from "../../components/ui.tsx";
import { dash } from "../../lib/api.ts";
import { useSummary } from "../../lib/data.ts";
import { t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";

const fields = [
  { key: "full_name", from: "fullName", label: "Full name", section: "Personal", mode: "text" },
  { key: "phone", from: "phone", label: "Phone", section: "Personal", mode: "tel" },
  { key: "whatsapp", from: "whatsapp", label: "WhatsApp", section: "Personal", mode: "tel" },
  { key: "company_name", from: "companyName", label: "Company", section: "Personal", mode: "text" },
  { key: "address", from: "address", label: "Address", section: "Billing address", mode: "text" },
  { key: "city", from: "city", label: "City", section: "Billing address", mode: "text" },
  { key: "state_region", from: "stateRegion", label: "Region", section: "Billing address", mode: "text" },
  { key: "postal_code", from: "postalCode", label: "Postal code", section: "Billing address", mode: "text" },
  { key: "country", from: "country", label: "Country", section: "Billing address", mode: "text" },
] as const;

export default function Profile() {
  const summary = useSummary();
  const profile = () => summary.data()?.profile as Record<string, unknown> | undefined;
  const [values, setValues] = createSignal<Record<string, string>>({});
  const original = (from: string) => String(profile()?.[from] ?? "");

  createEffect(() => {
    if (profile()) setValues(Object.fromEntries(fields.map((field) => [field.key, original(field.from)])));
  });

  const changed = () =>
    Object.fromEntries(
      fields
        .filter((field) => (values()[field.key] ?? "").trim() !== original(field.from))
        .map((field) => [field.key, (values()[field.key] ?? "").trim()]),
    );
  const nameMissing = () => !(values().full_name ?? "").trim();

  return (
    <Page title={t("Profile")} back>
      <Show when={profile()} fallback={<Show when={summary.error()} fallback={<Loading />}><ErrorView error={summary.error()} onRetry={() => void summary.refetch()} /></Show>}>
        <p class="muted small">{t("Your email is {email}. It is used to sign in and can be changed on the web dashboard.", { email: String(profile()?.email ?? "") })}</p>
        <For each={["Personal", "Billing address"] as const}>
          {(section) => (
            <Section title={t(section)}>
              <div class="stack">
                <For each={fields.filter((field) => field.section === section)}>
                  {(field) => (
                    <Field
                      label={t(field.label)}
                      value={values()[field.key] ?? ""}
                      onValue={(text) => setValues((current) => ({ ...current, [field.key]: text }))}
                      inputMode={field.mode}
                      autocapitalize={field.key === "postal_code" ? "characters" : "words"}
                      error={field.key === "full_name" && nameMissing() ? t("Enter your name.") : null}
                    />
                  )}
                </For>
              </div>
            </Section>
          )}
        </For>
        <Button
          label={t("Save changes")}
          disabled={nameMissing() || Object.keys(changed()).length === 0}
          onClick={async () => {
            const ok = await run(async () => { await dash("/account/profile/update", changed()); await invalidate("summary"); }, t("Account changes saved"));
            if (ok) history.back();
          }}
        />
      </Show>
    </Page>
  );
}
