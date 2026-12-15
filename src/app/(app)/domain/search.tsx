import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Text, View } from "react-native";

import { useToast } from "@/components/feedback";
import { Button, Card, Field, Pill, Screen } from "@/components/ui";
import { config } from "@/config";
import { product } from "@/lib/api";
import { usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

type Result = {
  domainName: string;
  registrar: { available?: boolean; isAvailable?: boolean; isPremium?: boolean; customerPriceUsd?: number | null; error?: string | null };
  price: { registration_price_usd: number; renewal_price_usd: number } | null;
};

export default function DomainSearch() {
  const colors = useColors();
  const { t, locale } = useI18n();
  const notify = useToast();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    const domainName = query.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!domainName) return;
    const name = domainName.includes(".") ? domainName : `${domainName}.com`;
    setBusy(true);
    try {
      const result = await product<{ results: Result[] }>("domain", "search", "/", { domainName: name });
      setResults(result.results ?? []);
    } catch (error) {
      notify("danger", t("Domain search failed"), error instanceof Error ? t(error.message) : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Field placeholder={t("mybusiness.cm")} value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="search" onSubmitEditing={() => void search()} />
        </View>
        <Button icon="search" label="" loading={busy} onPress={search} />
      </View>
      {results?.map((result) => {
        const available = result.registrar.available ?? result.registrar.isAvailable ?? false;
        const price = result.registrar.customerPriceUsd ?? result.price?.registration_price_usd ?? null;
        return (
          <Card key={result.domainName} style={{ gap: space.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md }}>
              <Text style={[font.h3, { color: colors.text, flex: 1 }]} numberOfLines={1}>{result.domainName}</Text>
              <Pill label={available ? t("Available") : t("Taken")} tone={available ? "success" : "neutral"} />
            </View>
            {available && price != null ? (
              <Text style={[font.body, { color: colors.textSecondary }]}>
                {t("{price} the first year", { price: usd(price, locale) })}
                {result.price?.renewal_price_usd ? ` · ${t("then {price} per year", { price: usd(result.price.renewal_price_usd, locale) })}` : ""}
                {result.registrar.isPremium ? ` · ${t("Premium")}` : ""}
              </Text>
            ) : null}
            {result.registrar.error ? <Text style={[font.small, { color: colors.danger }]}>{result.registrar.error}</Text> : null}
            {available ? <Button label={t("Register on the web dashboard")} icon="open-outline" onPress={() => WebBrowser.openBrowserAsync(`${config.dashUrl}/domains`)} /> : null}
          </Card>
        );
      })}
      {results && !results.length ? <Text style={[font.body, { color: colors.textSecondary }]}>{t("No result for this name.")}</Text> : null}
      <Text style={[font.small, { color: colors.textMuted }]}>{t("Registration asks for the owner's contact details, so it finishes on the web dashboard.")}</Text>
    </Screen>
  );
}
