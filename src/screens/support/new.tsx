import { useNavigate } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { notify } from "../../components/feedback.tsx";
import { Banner, Button, Field, Page, tap } from "../../components/ui.tsx";
import { dash } from "../../lib/api.ts";
import { errorText, t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";

const departments = [
  { recipient: "support@kmerhosting.com", label: "Technical support" },
  { recipient: "billing@kmerhosting.com", label: "Billing" },
  { recipient: "sales@kmerhosting.com", label: "Sales" },
  { recipient: "migrations@kmerhosting.com", label: "Migrations" },
  { recipient: "hello@kmerhosting.com", label: "General" },
];

export default function NewTicket() {
  const navigate = useNavigate();
  const [recipient, setRecipient] = createSignal(departments[0].recipient);
  const [subject, setSubject] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);

  const submit = async () => {
    setError(null);
    if (subject().trim().length < 3) return setError(t("Subject must be at least 3 characters."));
    if (message().trim().length < 10) return setError(t("Message must be at least 10 characters."));
    try {
      const result = await dash<{ ticketId: string; reference?: string }>("/account/support/tickets", { recipient: recipient(), subject: subject().trim(), message: message().trim(), attachments: [] });
      await invalidate("support");
      notify("success", t("Request sent"), result.reference ? t("Reference {reference}", { reference: result.reference }) : undefined);
      navigate(`/support/${encodeURIComponent(result.ticketId)}`, { replace: true });
    } catch (cause) {
      setError(errorText(cause) || t("Something went wrong."));
    }
  };

  return (
    <Page title={t("New ticket")} back>
      <form class="stack" onSubmit={(event) => event.preventDefault()}>
        <span class="field-label">{t("Department")}</span>
        <div class="inline wrap">
          <For each={departments}>
            {(department) => <button type="button" class={`chip ${department.recipient === recipient() ? "active" : ""}`} onClick={() => { tap(); setRecipient(department.recipient); }}>{t(department.label)}</button>}
          </For>
        </div>
        <Field label={t("Subject")} value={subject()} onValue={setSubject} maxLength={200} />
        <Field label={t("Message")} value={message()} onValue={setMessage} multiline rows={7} maxLength={10000} hint={t("Don't send passwords, keys or card details.")} />
        <Show when={error()}><Banner tone="danger" title={error()!} /></Show>
        <Button label={t("Send")} icon="send" onClick={submit} />
      </form>
    </Page>
  );
}
