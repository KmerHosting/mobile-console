# Changelog

All notable changes to the KmerHosting mobile console. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-15

The app is rebuilt with Tauri 2, Rust and SolidJS, on the stack of Rekko for Android. Every screen of 1.0.0 is kept.

### Changed

- A Rust core now does every network call: Supabase sign-in and session refresh, the dashboard's functions, the VPS portal session and the terminal. The session stays in the app's private storage.
- The screens are written in SolidJS, with Carbon icons and Google Sans Flex, in light and dark.
- The terminal runs xterm.js in the app, with a row of extra keys and a button that copies the output.
- Invoices and receipts are saved to Downloads/KmerHosting and open in the PDF viewer.
- The Turnstile check for email sign-in opens in a native dialog.

### Security

- The app refuses card and PayPal payments, top-ups through another gateway than CamerPay or NotchPay, and KVM orders before any request leaves the device.
- Notification links only open KmerHosting pages over HTTPS.

## [1.0.0] - 2026-12-15

First release, built with Expo and React Native.
