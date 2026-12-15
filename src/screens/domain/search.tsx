import { createSignal, For, Show } from "solid-js";

import { notify } from "../../components/feedback.tsx";
import { Button, Card, Field, Page, Pill } from "../../components/ui.tsx";
import { product } from "../../lib/api.ts";
import { usd } from "../../lib/format.ts";
import { errorText, locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";

type Result = {
  domainName: string;
  registrar: { available?: boolean; isAvailable?: boolean; isPremium?: boolean; customerPriceUsd?: number | null; error?: string | null };
  price: { registration_price_usd: number; renewal_price_usd: number } | null;
};

export default function DomainSearch() {
  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<Result[] | null>(null);
  const [busy, setBusy] = createSignal(false);

  const search = async () => {
    const domainName = query().trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!domainName) return;
    const name = domainName.includes(".") ? domainName : `${domainName}.com`;
    setBusy(true);
    try {
      const result = await product<{ results: Result[] }>("domain", "search", "/", { domainName: name });
      setResults(result.results ?? []);
    } catch (error) {
      notify("danger", t("Domain search failed"), errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t("Find a domain")} back>
      <form class="inline end" onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <div class="grow"><Field placeholder={t("mybusiness.cm")} value={query()} onValue={setQuery} autocapitalize="none" autocorrect="off" inputMode="url" enterkeyhint="search" /></div>
        <Button block={false} icon="search" label="" loading={busy()} onClick={search} />
      </form>
      <For each={results() ?? []}>
        {(result) => {
          const available = result.registrar.available ?? result.registrar.isAvailable ?? false;
          const price = result.registrar.customerPriceUsd ?? result.price?.registration_price_usd ?? null;
          return (
            <Card class="stack">
              <div class="inline between">
                <strong class="card-title ellipsis grow">{result.domainName}</strong>
                <Pill label={available ? t("Available") : t("Taken")} tone={available ? "success" : "neutral"} />
              </div>
              <Show when={available && price != null}>
                <span class="muted">
                  {t("{price} the first year", { price: usd(price, locale()) })}
                  {result.price?.renewal_price_usd ? ` · ${t("then {price} per year", { price: usd(result.price.renewal_price_usd, locale()) })}` : ""}
                  {result.registrar.isPremium ? ` · ${t("Premium")}` : ""}
                </span>
              </Show>
              <Show when={result.registrar.error}><span class="small tone-text-danger">{result.registrar.error}</span></Show>
              <Show when={available}><Button label={t("Register on the web dashboard")} icon="open" onClick={() => openExternal("https://dash.kmerhosting.com/domains")} /></Show>
            </Card>
          );
        }}
      </For>
      <Show when={results() && !results()!.length}><p class="muted">{t("No result for this name.")}</p></Show>
      <p class="faint small">{t("Registration asks for the owner's contact details, so it finishes on the web dashboard.")}</p>
    </Page>
  );
}
