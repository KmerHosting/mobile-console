import { Navigate, Route, Router, useLocation, useNavigate, type RouteSectionProps } from "@solidjs/router";
import { createEffect, For, lazy, Show } from "solid-js";

import { FeedbackLayer } from "./components/feedback.tsx";
import { Icon } from "./components/icon.tsx";
import { Spinner, tap } from "./components/ui.tsx";
import { auth, ready } from "./lib/auth.ts";
import { useSummary, useTickets } from "./lib/data.ts";
import { t } from "./lib/i18n.ts";
import type { IconName } from "./lib/icons.ts";
import { ForgotPassword, Mfa, SignIn, SignUp } from "./screens/auth.tsx";
import Account from "./screens/tabs/account.tsx";
import Billing from "./screens/tabs/billing.tsx";
import Home from "./screens/tabs/home.tsx";
import Services from "./screens/tabs/services.tsx";
import Support from "./screens/tabs/support.tsx";

const LxcList = lazy(() => import("./screens/lxc/list.tsx"));
const LxcDetail = lazy(() => import("./screens/lxc/detail.tsx"));
const Terminal = lazy(() => import("./screens/lxc/terminal.tsx"));
const KvmDetail = lazy(() => import("./screens/kvm/detail.tsx"));
const Domains = lazy(() => import("./screens/domain/list.tsx"));
const DomainSearch = lazy(() => import("./screens/domain/search.tsx"));
const DomainDetail = lazy(() => import("./screens/domain/detail.tsx"));
const HostingList = lazy(() => import("./screens/hosting/list.tsx"));
const HostingDetail = lazy(() => import("./screens/hosting/detail.tsx"));
const EmailList = lazy(() => import("./screens/email/list.tsx"));
const EmailDetail = lazy(() => import("./screens/email/detail.tsx"));
const ServiceDetail = lazy(() => import("./screens/service/detail.tsx"));
const TopUp = lazy(() => import("./screens/billing/topup.tsx"));
const Renewals = lazy(() => import("./screens/billing/renewals.tsx"));
const Invoices = lazy(() => import("./screens/billing/invoices.tsx"));
const Credit = lazy(() => import("./screens/billing/credit.tsx"));
const Ticket = lazy(() => import("./screens/support/ticket.tsx"));
const NewTicket = lazy(() => import("./screens/support/new.tsx"));
const Notifications = lazy(() => import("./screens/account/notifications.tsx"));
const Sessions = lazy(() => import("./screens/account/sessions.tsx"));
const Profile = lazy(() => import("./screens/account/profile.tsx"));
const Order = lazy(() => import("./screens/order.tsx"));

const publicPaths = ["/sign-in", "/sign-up", "/forgot-password"];
const tabs: Array<{ path: string; label: string; icon: IconName }> = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/services", label: "Services", icon: "grid" },
  { path: "/billing", label: "Billing", icon: "wallet" },
  { path: "/support", label: "Support", icon: "chat" },
  { path: "/account", label: "Account", icon: "person-circle" },
];

function TabBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const summary = useSummary();
  const tickets = useTickets();
  const badge = (path: string) => {
    if (path === "/billing") return (summary.data()?.debt?.balanceMicros ?? 0) > 0 ? "!" : null;
    if (path === "/support") {
      const answered = (tickets.data() ?? []).filter((ticket) => ticket.status === "answered").length;
      return answered ? String(answered) : null;
    }
    return null;
  };
  return (
    <nav class="tab-bar">
      <For each={tabs}>
        {(tab) => (
          <button
            class={`tab ${location.pathname === tab.path ? "active" : ""}`}
            aria-current={location.pathname === tab.path ? "page" : undefined}
            onClick={() => { tap(); if (location.pathname !== tab.path) navigate(tab.path, { replace: true }); }}
          >
            <span class="tab-icon">
              <Icon name={tab.icon} size={22} />
              <Show when={badge(tab.path)}><span class="badge">{badge(tab.path)}</span></Show>
            </span>
            <span class="tab-label">{t(tab.label)}</span>
          </button>
        )}
      </For>
    </nav>
  );
}

function Shell(props: RouteSectionProps) {
  const navigate = useNavigate();
  const isPublic = () => publicPaths.includes(props.location.pathname);
  const isTab = () => tabs.some((tab) => tab.path === props.location.pathname);

  // Keep the screen in step with the session: sign-in screens when signed out, the second
  // factor when the account asks for it, and the app once signed in.
  createEffect(() => {
    if (!ready()) return;
    const state = auth();
    const path = props.location.pathname;
    if (!state.signedIn) {
      if (!publicPaths.includes(path)) navigate("/sign-in", { replace: true });
    } else if (state.mfaFactorId) {
      if (path !== "/mfa") navigate("/mfa", { replace: true });
    } else if (publicPaths.includes(path) || path === "/mfa") {
      navigate("/", { replace: true });
    }
  });

  return (
    <Show when={ready()} fallback={<div class="splash"><img src="/mark.png" alt="" width="72" height="72" /><Spinner size={22} /></div>}>
      <Show when={auth().signedIn || isPublic()} fallback={<div class="splash"><Spinner size={22} /></div>}>
        <div class={isTab() && auth().signedIn ? "app with-tabs" : "app"}>
          {props.children}
          <Show when={isTab() && auth().signedIn && !auth().mfaFactorId}><TabBar /></Show>
        </div>
      </Show>
      <FeedbackLayer />
    </Show>
  );
}

export default function App() {
  return (
    <Router root={Shell}>
      <Route path="/sign-in" component={SignIn} />
      <Route path="/sign-up" component={SignUp} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/mfa" component={Mfa} />
      <Route path="/" component={Home} />
      <Route path="/services" component={Services} />
      <Route path="/billing" component={Billing} />
      <Route path="/support" component={Support} />
      <Route path="/account" component={Account} />
      <Route path="/lxc" component={LxcList} />
      <Route path="/lxc/:id" component={LxcDetail} />
      <Route path="/lxc/:id/terminal" component={Terminal} />
      <Route path="/kvm/:id" component={KvmDetail} />
      <Route path="/domain" component={Domains} />
      <Route path="/domain/search" component={DomainSearch} />
      <Route path="/domain/:id" component={DomainDetail} />
      <Route path="/hosting" component={HostingList} />
      <Route path="/hosting/:id" component={HostingDetail} />
      <Route path="/email" component={EmailList} />
      <Route path="/email/:id" component={EmailDetail} />
      <Route path="/service/:id" component={ServiceDetail} />
      <Route path="/topup" component={TopUp} />
      <Route path="/renewals" component={Renewals} />
      <Route path="/invoices" component={Invoices} />
      <Route path="/credit" component={Credit} />
      <Route path="/support/new" component={NewTicket} />
      <Route path="/support/:id" component={Ticket} />
      <Route path="/notifications" component={Notifications} />
      <Route path="/sessions" component={Sessions} />
      <Route path="/profile" component={Profile} />
      <Route path="/order" component={Order} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </Router>
  );
}
