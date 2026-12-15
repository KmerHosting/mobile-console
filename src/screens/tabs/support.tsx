import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Async, Button, Card, Empty, List, Page, Row, Section, Title } from "../../components/ui.tsx";
import { useTickets } from "../../lib/data.ts";
import { relativeTime } from "../../lib/format.ts";
import { language, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import type { SupportTicket } from "../../lib/types.ts";

export default function Support() {
  const navigate = useNavigate();
  const tickets = useTickets();

  const TicketRow = (props: { ticket: SupportTicket }) => (
    <Row
      icon="chat"
      iconTone={props.ticket.status === "answered" ? "success" : "info"}
      title={props.ticket.subject}
      subtitle={`#${props.ticket.reference} · ${relativeTime(props.ticket.lastReplyAt || props.ticket.updatedAt, language())}`}
      right={<StatusPill status={props.ticket.status} />}
      onClick={() => navigate(`/support/${encodeURIComponent(props.ticket.id)}`)}
    />
  );

  return (
    <Page onRefresh={() => tickets.refetch()}>
      <div class="inline between">
        <Title>{t("Support")}</Title>
        <Button compact block={false} icon="edit" label={t("New ticket")} onClick={() => navigate("/support/new")} />
      </div>
      <Async query={tickets}>
        {(list) => (
          <Show
            when={list.length}
            fallback={
              <Card>
                <Empty icon="chat" title={t("No tickets yet")} message={t("Our team answers questions about billing, servers, domains and migrations.")} action={<Button block={false} label={t("Contact support")} onClick={() => navigate("/support/new")} />} />
              </Card>
            }
          >
            <Show when={list.filter((ticket) => ticket.status !== "closed").length}>
              <Section title={t("Open")}><List><For each={list.filter((ticket) => ticket.status !== "closed")}>{(ticket) => <TicketRow ticket={ticket} />}</For></List></Section>
            </Show>
            <Show when={list.filter((ticket) => ticket.status === "closed").length}>
              <Section title={t("Closed")}><List><For each={list.filter((ticket) => ticket.status === "closed").slice(0, 20)}>{(ticket) => <TicketRow ticket={ticket} />}</For></List></Section>
            </Show>
          </Show>
        )}
      </Async>
      <Section title={t("Other ways to reach us")}>
        <List>
          <Row icon="mail" title="support@kmerhosting.com" subtitle={t("Write to us by email")} onClick={() => void openExternal("mailto:support@kmerhosting.com")} />
          <Row icon="globe" title={t("Help center")} subtitle="kmerhosting.com" onClick={() => void openExternal("https://kmerhosting.com")} />
        </List>
      </Section>
    </Page>
  );
}
