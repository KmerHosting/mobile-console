import assert from "node:assert/strict";
import { test } from "node:test";

import { bytes, daysUntil, initials, percent, usd, usdFromMicros } from "../src/lib/format.ts";
import { canonicalId, domainRecordId, sameName, serviceHref, serviceKind, statusTone } from "../src/lib/services.ts";
import { fillTemplate, parseAuthRedirect, ticketFromAuthorizeUrl } from "../src/lib/text.ts";

test("OAuth redirects give the code or the error", () => {
  assert.deepEqual(parseAuthRedirect("kmerhosting://auth/callback?code=abc123"), { code: "abc123", error: null });
  assert.deepEqual(parseAuthRedirect("kmerhosting://auth/callback#error=access_denied&error_description=Denied"), { code: null, error: "Denied" });
  assert.deepEqual(parseAuthRedirect("kmerhosting://auth/callback"), { code: null, error: null });
});

test("the VPS portal ticket comes from the authorize URL", () => {
  assert.equal(ticketFromAuthorizeUrl("https://lxc.kmerhosting.com/auth/kmerhosting?kh_sso=T1&returnTo=%2Fdeploy"), "T1");
  assert.equal(ticketFromAuthorizeUrl("not a url"), null);
});

test("templates fill known placeholders only", () => {
  assert.equal(fillTemplate("Pay {amount} now", { amount: "$5.00" }), "Pay $5.00 now");
  assert.equal(fillTemplate("{a} and {b}", { a: 1 }), "1 and {b}");
});

test("money and sizes", () => {
  assert.equal(usd(5), "$5.00");
  assert.equal(usdFromMicros(12_500_000), "$12.50");
  assert.equal(usd(null), "—");
  assert.equal(bytes(1536), "1.5 KB");
  assert.equal(bytes(10 * 1024 ** 3), "10 GB");
  assert.equal(percent(5, 10), 0.5);
  assert.equal(percent(5, 0), null);
  assert.equal(initials("Ada Lovelace"), "AL");
  assert.equal(daysUntil(new Date(Date.UTC(2026, 0, 11)).toISOString(), Date.UTC(2026, 0, 1)), 10);
});

test("services map to the right screen", () => {
  const base = { id: "service:abc", name: "example.cm", plan: null, status: "active", features: [], renewsAt: null };
  assert.equal(serviceKind({ category: "LXC VPS", detailView: "service:lxc" }), "lxc");
  assert.equal(serviceKind({ category: "cPanel Reseller Hosting", detailView: "service:reseller-hosting" }), "reseller");
  assert.equal(serviceKind({ category: "DirectAdmin Shared Hosting", detailView: "service:shared-directadmin" }), "hosting");
  assert.equal(canonicalId("service:abc"), "abc");
  assert.equal(domainRecordId({ managementId: "domain-record:42" }), "42");
  assert.equal(serviceHref({ ...base, category: "Domain", detailView: "service:domain", managementId: "domain-record:42" }), "/domain/42");
  assert.equal(serviceHref({ ...base, category: "Email Hosting", detailView: "service:email" }), "/email?name=example.cm");
  assert.equal(serviceHref({ ...base, category: "KVM VPS", detailView: "service:kvm", managementId: "kvm-1" }), "/kvm/kvm-1");
  assert.equal(statusTone("running"), "success");
  assert.equal(statusTone("suspended"), "danger");
});

test("names match whole names only", () => {
  assert.ok(sameName("Example.com", "example.com"));
  assert.ok(sameName("www.example.com", "example.com"));
  assert.ok(sameName("example.com (Starter)", "example.com"));
  assert.ok(!sameName("myshop.cm", "shop.cm"));
  assert.ok(!sameName("shop.cm.example.org", "shop.cm"));
  assert.ok(!sameName("", "shop.cm"));
});
