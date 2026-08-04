# Institutional Access

Use this reference only after public and user-authorized Sci-Hub stages leave unresolved papers.

## Session Rules

- Let the user connect and authenticate. Never collect credentials or session exports.
- Reuse a browser session only with the user's confirmation.
- Open DOI resolver URLs (`https://doi.org/<doi>`) rather than constructing institution-specific proxy URLs.
- Test one paper per publisher before batching.
- Stop when the page requests reauthentication or displays a CAPTCHA.
- Close only pages created for the task. Do not close the user's browser.

## PDF Discovery

Prefer visible publisher controls whose text clearly indicates `PDF`, `Download PDF`, or `View PDF`. Treat generic `Download` links cautiously.

After download:

1. Confirm the file begins with `%PDF-`.
2. Confirm it is larger than 5 KB.
3. Import it with `scripts/download_papers.js --import-file ... --method vpn`.

Do not record success based only on a `.pdf` extension or HTTP 200 response.

## Failure Handling

Record the specific reason in the final report:

- institution login required
- institution has no subscription
- CAPTCHA or anti-bot challenge
- no PDF control found
- download returned HTML or an invalid PDF
- browser automation unavailable

Do not loop indefinitely over selectors or publisher redirects. Leave unresolved items in `awaiting_institution` for manual retrieval.
