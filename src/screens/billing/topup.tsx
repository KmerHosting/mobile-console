import { createSignal, For, onCleanup, Show } from "solid-js";

import { Icon } from "../../components/icon.tsx";
import { Banner, Button, Card, Field, Loading, Page, Section, tap } from "../../components/ui.tsx";
import { dash, idempotencyKey } from "../../lib/api.ts";
import { usd } from "../../lib/format.ts";
import { errorText, locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { invalidate } from "../../lib/query.ts";
import { topupAmount, type TopupGateway } from "../../lib/routes.ts";

// Only the gateways open to customers today: CamerPay (card page and Mobile Money) and
// NotchPay (Mobile Money). Direct card payments stay off until they are live.
const gateways: Array<{ id: TopupGateway; title: string; detail: string; icon: "phone" | "card" }> = [
  { id: "notchpay", title: "Mobile Money", detail: "Orange Money, MTN MoMo · NotchPay", icon: "phone" },
  { id: "camerpay_momo", title: "Mobile Money 2", detail: "Orange Money, MTN MoMo · CamerPay", icon: "phone" },
  { id: "camerpay", title: "Bank card", detail: "Visa, Mastercard · CamerPay", icon: "card" },
];
const presets = [5, 10, 25, 50, 100];
type Status = "completed" | "pending" | "processing" | "failed" | "cancelled" | "refunded";

export default function TopUp() {
  const [amount, setAmount] = createSignal("10");
  const [gateway, setGateway] = createSignal<TopupGateway>("notchpay");
  const [error, setError] = createSignal<string | null>(null);
  const [invoice, setInvoice] = createSignal<{ id: string; payUrl: string } | null>(null);
  const [status, setStatus] = createSignal<Status | "checking" | null>(null);
  const [reason, setReason] = createSignal<string | null>(null);
  let requestKey = idempotencyKey("topup");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fresh = () => { requestKey = idempotencyKey("topup"); };

  const value = () => Number(amount().replace(",", "."));
  const valid = () => topupAmount(amount()) !== null;

  const check = async (id: string, attempt = 0) => {
    clearTimeout(timer);
    setStatus((current) => current ?? "checking");
    try {
      const result = await dash<{ status: Status; failureReason: string | null }>("/account/camerpay/status", { invoiceId: id });
      setStatus(result.status);
      setReason(result.failureReason);
      if (result.status === "completed") void invalidate("summary", "credit", "documents");
      else if ((result.status === "pending" || result.status === "processing") && attempt < 60) timer = setTimeout(() => void check(id, attempt + 1), 5000);
    } catch (cause) {
      setStatus("pending");
      setReason(errorText(cause));
    }
  };

  // The payment page opens in the browser; check again as soon as the app is back in front.
  const onVisible = () => {
    const current = invoice();
    if (document.visibilityState === "visible" && current && status() !== "completed") void check(current.id);
  };
  document.addEventListener("visibilitychange", onVisible);
  onCleanup(() => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  });

  const pay = async () => {
    setError(null);
    const amountUsd = topupAmount(amount());
    if (!amountUsd) return setError(t("Enter an amount between $5 and $5,000."));
    try {
      const result = await dash<{ payUrl: string; invoiceId: string }>("/account/camerpay/initiate", {
        amountUsd,
        gateway: gateway(),
        requestKey,
        paymentCountry: "CM",
        paymentCurrency: "XAF",
      });
      setInvoice({ id: result.invoiceId, payUrl: result.payUrl });
      setStatus(null);
      await openExternal(result.payUrl);
      void check(result.invoiceId);
    } catch (cause) {
      fresh();
      setError(errorText(cause) || t("Unable to create the payment link."));
    }
  };

  return (
    <Page title={t("Add credit")} back>
      <Show
        when={invoice()}
        fallback={
          <>
            <Section title={t("Amount in USD")}>
              <div class="inline wrap">
                <For each={presets}>
                  {(preset) => (
                    <button class={`chip ${value() === preset ? "active" : ""}`} onClick={() => { tap(); setAmount(String(preset)); fresh(); }}>
                      {usd(preset, locale()).replace(/[.,]00/, "")}
                    </button>
                  )}
                </For>
              </div>
              <Field value={amount()} onValue={(text) => { setAmount(text.replace(/[^0-9.,]/g, "")); fresh(); }} inputMode="decimal" hint={t("Enter between $5 and $5,000.")} />
            </Section>
            <Section title={t("Payment method")}>
              <For each={gateways}>
                {(option) => (
                  <Card class={`choice ${option.id === gateway() ? "active" : ""}`} onClick={() => { setGateway(option.id); fresh(); }}>
                    <Icon name={option.icon} size={22} class={option.id === gateway() ? "brand-text" : "muted"} />
                    <span class="grow stack-tight">
                      <strong>{t(option.title)}</strong>
                      <span class="muted small">{option.detail}</span>
                    </span>
                    <span class={`radio ${option.id === gateway() ? "on" : ""}`} />
                  </Card>
                )}
              </For>
              <Show when={gateway() !== "camerpay"}><span class="faint small">{t("Mobile Money is charged in XAF at the exchange rate of the day.")}</span></Show>
            </Section>
            <Show when={error()}><Banner tone="danger" title={error()!} /></Show>
            <Button label={valid() ? t("Pay {amount}", { amount: usd(value(), locale()) }) : t("Pay")} disabled={!valid()} onClick={pay} />
            <p class="faint small center-text">{t("You finish the payment on the provider's secure page. Provider fees may apply.")}</p>
          </>
        }
      >
        {(current) => {
          const done = () => status() === "completed";
          const failed = () => ["failed", "cancelled", "refunded"].includes(status() ?? "");
          return (
            <>
              <Show when={status() !== null && status() !== "checking"} fallback={<Loading label={t("Checking the payment…")} />}>
                <Banner
                  tone={done() ? "success" : failed() ? "danger" : "warning"}
                  title={done() ? t("Recharge successful") : status() === "cancelled" ? t("Payment cancelled") : failed() ? t("Recharge failed") : t("Payment pending")}
                  message={done() ? t("The credit was added to your account.") : failed() ? reason() || t("No credit was added.") : t("The payment provider is still processing the payment. This page refreshes by itself.")}
                />
              </Show>
              <Show
                when={!done()}
                fallback={<Button label={t("Done")} onClick={() => history.back()} />}
              >
                <Button label={t("Open the payment page again")} variant="secondary" onClick={async () => { await openExternal(current().payUrl); void check(current().id); }} />
                <Button label={t("Check the status")} variant="ghost" onClick={() => check(current().id)} />
                <Show when={failed()}><Button label={t("Start a new payment")} onClick={() => { fresh(); setInvoice(null); setStatus(null); }} /></Show>
              </Show>
              <p class="faint small">{t("Reference {reference}", { reference: current().id })}</p>
            </>
          );
        }}
      </Show>
    </Page>
  );
}
