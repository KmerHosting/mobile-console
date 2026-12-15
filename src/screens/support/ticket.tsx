import { useParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { confirm, run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Button, Card, Field, Inline, Page } from "../../components/ui.tsx";
import { dash } from "../../lib/api.ts";
import { useTicket } from "../../lib/data.ts";
import { formatDateTime } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { invalidate, setQueryData } from "../../lib/query.ts";

export default function Ticket() {
  const params = useParams<{ id: string }>();
  const id = () => params.id;
  const thread = useTicket(id);
  const [reply, setReply] = createSignal("");

  const update = (next: unknown) => {
    setQueryData(`support:${id()}`, next);
    void invalidate("support");
  };

  const send = () =>
    run(async () => {
      update(await dash("/account/support/reply", { ticketId: id(), message: reply().trim(), attachments: [] }));
      setReply("");
    }, t("Reply sent"));

  const close = async () => {
    if (!(await confirm(t("Close this ticket?"), t("You can still open a new ticket later."), t("Close"), t("Cancel")))) return;
    await run(async () => update(await dash("/account/support/close", { ticketId: id() })), t("Ticket closed"));
  };

  const rate = (rating: "up" | "down") => run(async () => update(await dash("/account/support/rate", { ticketId: id(), rating, comment: "" })), t("Thanks for your feedback"));

  return (
    <Page title={thread.data() ? `#${thread.data()!.ticket.reference}` : t("Support")} back onRefresh={() => thread.refetch()}>
      <Async query={thread}>
        {(data) => {
          const closed = () => data.ticket.status === "closed";
          return (
            <>
              <div class="stack-tight">
                <h2 class="card-title">{data.ticket.subject}</h2>
                <Inline><StatusPill status={data.ticket.status} /><span class="muted small">{data.ticket.department}</span></Inline>
              </div>
              <div class="messages">
                <For each={data.messages}>
                  {(message) => {
                    const mine = message.author === "customer";
                    return (
                      <div class={`message ${mine ? "mine" : ""}`}>
                        <div class="bubble">
                          <Show when={!mine}><span class="bubble-author">{message.authorName || t("KmerHosting support")}</span></Show>
                          <span class="selectable pre">{message.body}</span>
                          <Show when={message.attachments.length}><span class="small bubble-files">📎 {message.attachments.map((file) => file.name).join(", ")}</span></Show>
                        </div>
                        <span class="faint small">{formatDateTime(message.createdAt, locale())}</span>
                      </div>
                    );
                  }}
                </For>
              </div>
              <Show when={data.ticket.status === "answered" || closed()}>
                <Card class="stack">
                  <span class="muted small">{t("Was this answer helpful?")}</span>
                  <Inline>
                    <Button compact block={false} variant={data.ticket.rating === "up" ? "primary" : "secondary"} icon="thumbs-up" label={t("Yes")} onClick={() => rate("up")} />
                    <Button compact block={false} variant={data.ticket.rating === "down" ? "primary" : "secondary"} icon="thumbs-down" label={t("No")} onClick={() => rate("down")} />
                  </Inline>
                </Card>
              </Show>
              <Show when={!closed()} fallback={<p class="muted small center-text">{t("This ticket is closed.")}</p>}>
                <div class="stack">
                  <Field value={reply()} onValue={setReply} placeholder={t("Write a reply")} multiline rows={4} maxLength={10000} />
                  <Button icon="send" label={t("Send reply")} disabled={reply().trim().length < 2} onClick={send} />
                  <Button variant="ghost" label={t("Close the ticket")} onClick={close} />
                </div>
              </Show>
            </>
          );
        }}
      </Async>
    </Page>
  );
}
