# Changelog

All notable changes to `@backant-app/live-sdk` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-24

### Changed
- Releases are published by GitHub Actions on every `v*` tag, with OIDC Trusted Publishing.

### Fixed
- `useLive` recovers by itself after the server restarts. The connection is reopened (with a fresh auth token and growing delays) when the browser gives up on it, and every live query is subscribed again on the new connection. Previously data silently stopped updating until the page was refreshed.
- A failed connection now surfaces in `useLive().error` as an `Error` with a message, and clears once the connection is back.

## [0.1.0] - 2026-12-04

### Added
- Type-safe `createLiveSDK` client with `defineQuery`, `fetchQuery`, React hooks (`useLive`, `useFetch`), SSE subscription lifecycle, and optional `@backant-app/auth-sdk` Bearer token + `x-organization-id` header bridging.

## [0.0.3] - 2025-12-17

### Fixed
- Added diagnostic instrumentation to trace and verify `isUpdating` transitions during SSE query updates (subsequently cleaned up prior to `0.1.0`).

## [0.0.2] - 2025-12-17

### Added
- Separated `initialLoading` and `isUpdating` states in the `useLive` React hook to prevent UI flicker on background SSE updates.

## [0.0.1] - 2025-12-17

### Added
- Initial `live-sdk` preview package with SSE live query subscriptions (`useLive`, `useFetch`) and automatic `postinstall` TypeScript build support.
