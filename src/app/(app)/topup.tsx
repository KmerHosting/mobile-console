import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Banner, Button, Card, Field, Loading, Screen, Section, tap } from "@/components/ui";
import { keys } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, radius, space, useColors } from "@/theme";

// Only the gateways open to customers today: CamerPay (card page and Mobile Money) and
// NotchPay (Mobile Money). Direct card payments stay off until they are live.
type Gateway = "camerpay" | "notchpay" | "camerpay_momo";
const gateways: Array<{ id: Gateway; title: string; detail: string; icon: "card-outline" | "phone-portrait-outline" }> = [
  { id: "notchpay", title: "Mobile Money", detail: "Orange Money, MTN MoMo · NotchPay", icon: "phone-portrait-outline" },
  { id: "camerpay_momo", title: "Mobile Money 2", detail: "Orange Money, MTN MoMo · CamerPay", icon: "phone-portrait-outline" },
  { id: "camerpay", title: "Bank card", detail: "Visa, Mastercard · CamerPay", icon: "card-outline" },
];
const presets = [5, 10, 25, 50, 100];
type Status = "completed" | "pending" | "processing" | "failed" | "cancelled" | "refunded";

export default function TopUp() {
  const router = useRouter();
  const colors = useColors();
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const [amount, setAmount] = useState("10");
  const [gateway, setGateway] = useState<Gateway>("notchpay");
  const [error, setError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<{ id: string; payUrl: string } | null>(null);
  const [status, setStatus] = useState<Status | "checking" | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const requestKey = useRef(Crypto.randomUUID());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const value = Number(amount.replace(",", "."));
  const valid = Number.isFinite(value) && value >= 5 && value <= 5000;

  const check = async (id: string, attempt = 0) => {
    if (timer.current) clearTimeout(timer.current);
    setStatus((current) => current ?? "checking");
    try {
      const result = await dash<{ status: Status; failureReason: string | null }>("/account/camerpay/status", { invoiceId: id });
      setStatus(result.status);
      setReason(result.failureReason);
      if (result.status === "completed") {
        void client.invalidateQueries({ queryKey: keys.summary });
        void client.invalidateQueries({ queryKey: ["credit"] });
        void client.invalidateQueries({ queryKey: keys.documents });
      } else if ((result.status === "pending" || result.status === "processing") && attempt < 24) {
        timer.current = setTimeout(() => void check(id, attempt + 1), 5000);
      }
    } catch (cause) {
      setStatus("pending");
      setReason(cause instanceof Error ? cause.message : null);
    }
  };

  const pay = async () => {
    setError(null);
    if (!valid) return setError(t("Enter an amount between $5 and $5,000."));
    try {
      const result = await dash<{ payUrl: string; invoiceId: string }>("/account/camerpay/initiate", {
        amountUsd: value.toFixed(2),
        gateway,
        requestKey: requestKey.current,
        paymentCountry: "CM",
        paymentCurrency: "XAF",
      });
      setInvoice({ id: result.invoiceId, payUrl: result.payUrl });
      setStatus(null);
      await WebBrowser.openBrowserAsync(result.payUrl, { dismissButtonStyle: "done" });
      await check(result.invoiceId);
    } catch (cause) {
      requestKey.current = Crypto.randomUUID();
      setError(cause instanceof Error ? t(cause.message) : t("Unable to create the payment link."));
    }
  };

  if (invoice) {
    const done = status === "completed";
    const failed = status === "failed" || status === "cancelled" || status === "refunded";
    return (
      <Screen>
        {status === null || status === "checking" ? <Loading label={t("Checking the payment…")} /> : (
          <Banner
            tone={done ? "success" : failed ? "danger" : "warning"}
            title={done ? t("Recharge successful") : status === "cancelled" ? t("Payment cancelled") : failed ? t("Recharge failed") : t("Payment pending")}
            message={done ? t("The credit was added to your account.") : failed ? (reason || t("No credit was added.")) : t("The payment provider is still processing the payment. This page refreshes by itself.")}
          />
        )}
        {done ? <Button label={t("Done")} onPress={() => router.back()} /> : (
          <>
            <Button label={t("Open the payment page again")} variant="secondary" onPress={async () => { await WebBrowser.openBrowserAsync(invoice.payUrl); await check(invoice.id); }} />
            <Button label={t("Check the status")} variant="ghost" onPress={() => check(invoice.id)} />
            {failed ? <Button label={t("Start a new payment")} onPress={() => { requestKey.current = Crypto.randomUUID(); setInvoice(null); setStatus(null); }} /> : null}
          </>
        )}
        <Text style={[font.small, { color: colors.textMuted }]}>{t("Reference {reference}", { reference: invoice.id })}</Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <Section title={t("Amount in USD")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {presets.map((preset) => {
            const active = value === preset;
            return (
              <Pressable key={preset} onPress={() => { tap(); setAmount(String(preset)); }} style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: active ? colors.brand : colors.border, backgroundColor: active ? colors.brandTint : colors.surface }}>
                <Text style={[font.h3, { color: active ? colors.brand : colors.text }]}>{usd(preset, locale).replace(/[.,]00/, "")}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field value={amount} onChangeText={(text) => { setAmount(text.replace(/[^0-9.,]/g, "")); requestKey.current = Crypto.randomUUID(); }} keyboardType="decimal-pad" hint={t("Enter between $5 and $5,000.")} />
      </Section>
      <Section title={t("Payment method")}>
        {gateways.map((option) => {
          const active = option.id === gateway;
          return (
            <Card key={option.id} onPress={() => { setGateway(option.id); requestKey.current = Crypto.randomUUID(); }} style={{ flexDirection: "row", alignItems: "center", gap: space.md, borderColor: active ? colors.brand : colors.border, borderWidth: active ? 2 : 1 }}>
              <Ionicons name={option.icon} size={22} color={active ? colors.brand : colors.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={[font.h3, { color: colors.text }]}>{t(option.title)}</Text>
                <Text style={[font.small, { color: colors.textSecondary }]}>{option.detail}</Text>
              </View>
              <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={22} color={active ? colors.brand : colors.textMuted} />
            </Card>
          );
        })}
        {gateway !== "camerpay" ? <Text style={[font.small, { color: colors.textMuted }]}>{t("Mobile Money is charged in XAF at the exchange rate of the day.")}</Text> : null}
      </Section>
      {error ? <Banner tone="danger" title={error} /> : null}
      <Button label={valid ? t("Pay {amount}", { amount: usd(value, locale) }) : t("Pay")} disabled={!valid} onPress={pay} />
      <Text style={[font.small, { color: colors.textMuted, textAlign: "center" }]}>{t("You finish the payment on the provider's secure page. Provider fees may apply.")}</Text>
    </Screen>
  );
}
