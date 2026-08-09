# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [1.3] - 2026-08-09

### Fixed
- Adapt contact pagination at SnappyMail's final JSON transport layer so page-link
  requests reliably send the selected `Offset` and `Limit` in every popup lifecycle.
- Feed the untouched native paginator an equivalent page count, avoiding timing
  dependencies on already-bound Knockout view-model properties.

## [1.2] - 2026-08-09

### Fixed
- Preserve SnappyMail's already-bound native paginator and update its page count
  reactively, preventing an empty pagination `<nav>` when the popup view model is
  enhanced after Knockout has built the dialog.

## [1.1] - 2026-08-09

### Fixed
- Keep the native pagination links visible and place the compact page-size selector
  directly beside them, without a text label.
- Reliably reload contacts with the selected `Limit` immediately after a change and
  whenever the contacts popup is reopened from Compose.

## [1.0] - 2026-08-09

### Added
- A **Per page** selector in SnappyMail's contacts popup with choices for 25, 50,
  100, 250, 500, or 1000 contacts.
- Dynamic contact-list requests and pagination based on the selected page size.
- Automatic page reset when the page size or contact search changes.
- Session-only behavior: the selection remains while SnappyMail is open and resets
  to the native 50-contact default after a browser refresh.
