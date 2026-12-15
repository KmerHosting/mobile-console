import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";

import { useRun } from "@/components/feedback";
import { Button, ErrorView, Field, Loading, Screen, Section } from "@/components/ui";
import { keys, useSummary } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { font, useColors } from "@/theme";

const fields = [
  { key: "full_name", from: "fullName", label: "Full name", section: "Personal" },
  { key: "phone", from: "phone", label: "Phone", section: "Personal", keyboard: "phone-pad" },
  { key: "whatsapp", from: "whatsapp", label: "WhatsApp", section: "Personal", keyboard: "phone-pad" },
  { key: "company_name", from: "companyName", label: "Company", section: "Personal" },
  { key: "address", from: "address", label: "Address", section: "Billing address" },
  { key: "city", from: "city", label: "City", section: "Billing address" },
  { key: "state_region", from: "stateRegion", label: "Region", section: "Billing address" },
  { key: "postal_code", from: "postalCode", label: "Postal code", section: "Billing address" },
  { key: "country", from: "country", label: "Country", section: "Billing address" },
] as const;

export default function Profile() {
  const router = useRouter();
  const colors = useColors();
  const { t } = useI18n();
  const client = useQueryClient();
  const run = useRun();
  const summary = useSummary();
  const profile = summary.data?.profile;
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!profile) return;
    setValues(Object.fromEntries(fields.map((field) => [field.key, String((profile as Record<string, unknown>)[field.from] ?? "")])));
  }, [profile]);

  if (summary.isPending) return <Loading />;
  if (summary.error || !profile) return <ErrorView error={summary.error} onRetry={() => summary.refetch()} />;

  const changed = Object.fromEntries(fields
    .filter((field) => (values[field.key] ?? "").trim() !== String((profile as Record<string, unknown>)[field.from] ?? ""))
    .map((field) => [field.key, (values[field.key] ?? "").trim()]));
  const nameMissing = !(values.full_name ?? "").trim();

  return (
    <Screen>
      <Text style={[font.small, { color: colors.textSecondary }]}>{t("Your email is {email}. It is used to sign in and can be changed on the web dashboard.", { email: profile.email })}</Text>
      {(["Personal", "Billing address"] as const).map((section) => (
        <Section key={section} title={t(section)}>
          {fields.filter((field) => field.section === section).map((field) => (
            <Field
              key={field.key}
              label={t(field.label)}
              value={values[field.key] ?? ""}
              onChangeText={(text) => setValues((current) => ({ ...current, [field.key]: text }))}
              keyboardType={"keyboard" in field ? field.keyboard : "default"}
              autoCapitalize={field.key === "postal_code" ? "characters" : "words"}
              error={field.key === "full_name" && nameMissing ? t("Enter your name.") : null}
            />
          ))}
        </Section>
      ))}
      <Button
        label={t("Save changes")}
        disabled={nameMissing || Object.keys(changed).length === 0}
        onPress={async () => {
          const ok = await run(async () => { await dash("/account/profile/update", changed); await client.invalidateQueries({ queryKey: keys.summary }); }, t("Account changes saved"));
          if (ok) router.back();
        }}
      />
    </Screen>
  );
}
