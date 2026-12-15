# KmerHosting mobile console

The KmerHosting customer dashboard as one app for Android and iOS. A customer signs in once and manages every service in the same place: domains, shared and reseller hosting, email hosting, LXC servers, billing, support and their account, without switching between the dashboard and the VPS portal.

*Français plus bas.*

## What the app covers

| Area | In the app |
| --- | --- |
| Sign in | Google, GitHub, or email and password (with the Turnstile check), sign up, password reset, two-step verification (TOTP) |
| Home | Credit, balance due, services that need attention, renewals in the next 30 days, recent activity |
| LXC servers | Start, restart, freeze, stop, live usage (CPU, memory, disk, network), terminal, snapshots (create, restore, delete), root password, automatic renewal, deploy a new server |
| KVM servers | Existing servers only: start, restart, shut down, force stop, snapshots, root password, renewals |
| Domains | DNS records (add, edit, delete), nameservers, transfer lock, WHOIS privacy, automatic renewal, sync with the registry, availability search |
| Shared and reseller hosting | One-tap sign-in to cPanel or DirectAdmin and the file manager, usage, connection details, automatic renewal, renew now, cancel or keep |
| Email hosting | Mailboxes (create, delete, change password), webmail, DNS repair, automatic renewal, renew, cancel or keep |
| Billing | Credit top-up with CamerPay (card page) and NotchPay or CamerPay (Mobile Money), automatic renewals for every service, invoices and receipts (PDF to Downloads), credit history |
| Support | Tickets (open, reply, close, rate), email contacts |
| Account | Profile, signed-in devices, notifications, language (English or French) |

Orders for new hosting, email and domain registrations open the matching page of the web dashboard, because checkout there asks for details (domain contacts, plan options) that stay on the web for now. KVM servers are out of stock, so the app does not offer them; customers who already have one can still manage it. Direct card payments stay off until they are live.

## Stack

Version 2 follows the stack of Rekko for Android:

- **Tauri 2** for the native Android (and iOS) shell, with a **Rust** core that does every network call: Supabase Auth, the dashboard's Edge Functions, the VPS portal API and the terminal WebSocket.
- **SolidJS** with TypeScript and Vite for the screens, Carbon icons and Google Sans Flex, in the dashboard's colours, light and dark.
- A small Kotlin plugin inside the app for what Android does natively: the Turnstile check in a dialog that presents the dashboard's address, and saving PDFs to Downloads.

| Folder | What it holds |
| --- | --- |
| `src/` | SolidJS screens, components and helpers, with their tests (`*.test.ts`) |
| `src-tauri/core/` | Rust logic without Tauri (PKCE, session, redirects, error messages, request guards), with its tests |
| `src-tauri/src/` | Tauri commands: sign-in, API calls, VPS portal session, terminal relay, documents |
| `src-tauri/gen/android/` | The Android project, with the `NativePlugin` Kotlin plugin |

## Architecture

The app holds no backend code and no secret. It calls the APIs the web dashboard already uses:

- Supabase Edge Functions (`dashboard-auth-v2`, `dashboard-service-inventory-v2`, `dashboard-renewals`, `dashboard-camerpay`, `dashboard-product-gateway`, `dashboard-kvm-provider`), authorised by the customer's own session.
- The VPS portal API (`lxc.kmerhosting.com`), reached with the dashboard's single sign-on ticket. The terminal relays the portal's WebSocket through Rust into xterm.js.

The session stays in the app's private storage. Before any call, the Rust side refuses what the app must not do: card and PayPal endpoints, top-ups through another gateway than CamerPay or NotchPay, and KVM orders.

The only values in this repository are public ones meant for clients: the Supabase URL, the Supabase publishable key and the Turnstile site key (`src-tauri/core/src/lib.rs`).

## Develop

Needs Node 22, Rust, and for Android the SDK, the NDK and Java 21.

```sh
npm ci
npm run check            # TypeScript
npm test                 # UI tests
cargo test --manifest-path src-tauri/Cargo.toml --workspace
npx tauri android dev    # on a device or an emulator
```

## Release

The `Build` workflow runs the tests and builds the Android APK and App Bundle on every push, and an iOS simulator build on a best-effort basis. A push to `main` whose version (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `CHANGELOG.md`) has no GitHub release yet publishes it as a pre-release. **Actions › Build › Run workflow** on `main` does the same.

**Android signing.** Add these repository secrets so builds are signed with your own key: `ANDROID_KEYSTORE_BASE64` (the `.jks` file in base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Without them, each build is signed with a throwaway test key, and the release says so.

**iOS.** An App Store or TestFlight build needs an Apple Developer account, a distribution certificate and a provisioning profile for the bundle identifier `com.kmerhosting.console`. The Turnstile check and PDF saving use the Android plugin, so on iOS email sign-in and documents need an iOS counterpart first; Google and GitHub sign-in work.

**Sign in with Google and GitHub.** The app returns from the browser to `kmerhosting://auth/callback`. That address must be listed in Supabase under Authentication › URL Configuration › Redirect URLs.

## License

AGPL-3.0, see [LICENSE](LICENSE).

---

## En français

L'application regroupe tout l'espace client KmerHosting pour Android et iOS : domaines, hébergement mutualisé et revendeur, hébergement e-mail, serveurs LXC (avec terminal), serveurs KVM existants, facturation, support et compte. Connexion par Google, GitHub ou e-mail.

- **Paiement** : recharge du crédit par CamerPay (page carte) et par NotchPay ou CamerPay (Mobile Money). Les renouvellements sont payés avec le crédit. Le paiement direct par carte reste désactivé.
- **Commandes** : la recherche de domaine et le déploiement LXC sont dans l'application ; les autres commandes ouvrent la page du tableau de bord web. Les serveurs KVM sont en rupture de stock et ne sont pas proposés.
- **Technologie** : Tauri 2 avec un cœur Rust (tous les appels réseau) et des écrans SolidJS, comme Rekko pour Android.
- **Sécurité** : aucun code serveur ni secret dans ce dépôt public, seulement les valeurs publiques prévues pour les clients.
- **Publication** : un push sur `main` avec une nouvelle version publie une préversion GitHub (APK, AAB, et build simulateur iOS si disponible). Voir la section Release pour la clé de signature Android et les besoins Apple.
