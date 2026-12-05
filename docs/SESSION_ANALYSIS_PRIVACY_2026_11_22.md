# Session Analysis privacy preparation — 22 November 2026

## Scope and publication boundary

The owner chose to retain actual in-game player display names in optional
Session Analysis input and requested a website disclosure. The privacy policy
now describes club/opponent information, match/performance data, saved-history
comparisons and squad-player display names/report-specific references. It states that
names are not anonymized, describes FC Clubs backend and OpenAI processing, and
separates the initial data agreement from AI generation consent.

Terms link directly to `privacy.html#session-analysis` and explain that AI
reports can contain errors. Neither page announces general availability, a
Plus price, unlimited reports, Pro report access, or a new public app version.
Public visibility on EA pages is not treated as permission to ignore privacy
obligations or other players' requests.

This is local source preparation on `codex/27.1.0-session-analysis`, based on
website `develop` / `main` at `734a020`. Nothing was pushed or published.
The normal homepage and public 27.0.6 release copy remain unchanged.

## Source alignment

- App `docs/SESSION_REPORT_FLOW.md` and
  `SessionReportFlowAccessCard.swift` describe explicit input agreement and
  separate OpenAI generation consent. Fixed reports make no OpenAI request;
  saved reopening makes no new generation request.
- The repaired native input keeps raw EA player keys and internal ordering keys
  local. The model input maps report-specific player references to actual saved
  display names, so players sharing a name remain separate without transmitting
  raw EA player keys. The website describes those references, not EA identifiers.
- Backend `docs/SESSION_REPORT_PRODUCT_POLICY.md` separates durable saved
  reports from full diagnostic input's 90-day lifetime. Saved reports do not
  expire automatically on subscription cancellation.
- Backend `docs/DIAGNOSTIC_RETENTION.md` and `openAIProvider.ts` retain distinct
  provider-side and FC Clubs retention. The copy does not promise zero provider
  retention, invoice precision, or absence of all third-party processing.
- Broader public-customer activation, final commercial terms, Pro input and
  cloud report sync remain separate readiness gates in the paired app roadmap.

## Validation

- `npm test`: 12 tests passed, including the Session Analysis privacy contract.
- `npm run build`: passed, including its prebuild test hook.
- `git diff --check`: passed.
- Direct-link structure and built privacy/terms output checked locally.
- Desktop/mobile visual acceptance was attempted through the in-app browser;
  the tool returned `Browser is not available: iab`. Chrome was not opened or
  used as a fallback. The existing legal layout/CSS is unchanged, but visual
  acceptance remains unverified.

No paid/model request, deployment, notification, device or iCloud operation was
performed. A later authorized website publication must verify the exact source
revision and live privacy/terms readback.
