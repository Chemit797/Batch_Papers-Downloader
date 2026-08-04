---
name: literature-download
description: Resolve and download academic PDFs from one or more DOIs, DOI lists, RIS, BibTeX, or CSV inputs. Use for literature collection, systematic reviews, meta-analyses, or requests to get paper PDFs. Search public sources first, optionally use Sci-Hub only after explicit user opt-in, then offer institution-authenticated browser access for unresolved papers.
---

# Literature Download

Use the bundled CLI for repeatable DOI extraction, PDF verification, progress tracking, and resume behavior. Do not improvise separate download scripts unless the bundled CLI cannot handle the input.

## Workflow

Follow this order:

1. Query public sources and download valid PDFs.
2. For unresolved papers, use Sci-Hub only when the user explicitly opted in for this batch.
3. For remaining papers, offer institution-authenticated browser access.
4. Mark anything still unresolved for manual retrieval.

Do not scan unrelated local folders for PDFs. Resume only from the selected output directory's `progress.json`.

## Prepare Input

Accept:

- RIS, BibTeX, CSV, or plain-text files containing DOIs
- One or more DOI strings supplied directly by the user

The CLI extracts and normalizes DOI values. It preserves legacy DOI punctuation when valid and rejects malformed values rather than guessing replacements.

Install the script dependency once from this skill directory:

```bash
npm install
```

Choose a dedicated output directory. Do not write PDFs into the skill directory.

## Stage 1: Public Sources

Run the public-source stage first:

```bash
node scripts/download_papers.js --input <input-file> --output <output-dir> --stage oa
```

For inline DOIs:

```bash
node scripts/download_papers.js --doi <doi> --output <output-dir> --stage oa
```

When the user provides an email for API identification, add `--email <email>` to enable Unpaywall and the OpenAlex polite pool. Do not invent or reuse an email without permission.

The CLI queries OpenAlex and Crossref, plus Unpaywall when an email is supplied. It verifies the `%PDF-` header and minimum file size before recording a success.

After the command finishes, read `<output-dir>/progress.csv`. If every paper is `downloaded_oa`, report the result and stop.

## Stage 2: Sci-Hub

Treat Sci-Hub as an optional fallback. The user must explicitly authorize it for the current batch. A direct request such as "use Sci-Hub for failures" counts as authorization. Otherwise, ask once before starting this stage.

After authorization, process only public-source failures:

```bash
node scripts/download_papers.js --output <output-dir> --stage scihub --allow-scihub
```

Override rotating mirrors when necessary:

```bash
node scripts/download_papers.js --output <output-dir> --stage scihub --allow-scihub \
  --scihub-mirror <mirror-url>
```

Do not attempt to solve CAPTCHAs automatically. Do not repeatedly hammer a blocked mirror. The CLI rate-limits papers, validates every response as a PDF, and records failures as `awaiting_institution`.

## Stage 3: Institutional Access

If `awaiting_institution` remains, ask whether the user wants to try institutional access. Do not request VPN usernames, passwords, cookies, session tokens, or exported browser profiles.

If the user agrees:

1. Ask the user to connect their VPN or institutional proxy themselves.
2. Ask the user to sign in through their browser themselves.
3. Wait for confirmation before accessing publisher pages.
4. Use an available browser-control tool with the signed-in session.
5. Test one unresolved DOI before processing more papers from the same publisher.
6. Pause for user action if a CAPTCHA or reauthentication page appears.

Read [references/institutional-access.md](references/institutional-access.md) before using browser automation.

After a valid institutional PDF is downloaded, import it into progress tracking:

```bash
node scripts/download_papers.js --output <output-dir> --doi <doi> \
  --import-file <downloaded-pdf> --method vpn
```

If the user declines institutional access, do not keep asking. Leave the paper in `awaiting_institution` and report it as requiring manual retrieval.

## Manual Results

Import a PDF obtained manually with:

```bash
node scripts/download_papers.js --output <output-dir> --doi <doi> \
  --import-file <downloaded-pdf> --method manual
```

The import command must reject HTML pages, truncated downloads, and files without a PDF header.

## Status Contract

Use only these statuses:

| Status | Meaning |
|:---|:---|
| `pending` | DOI has not been processed |
| `oa_unavailable` | Public sources did not yield a valid PDF |
| `downloaded_oa` | Valid PDF downloaded from a public candidate |
| `downloaded_scihub` | Valid PDF downloaded through the authorized Sci-Hub stage |
| `awaiting_institution` | Public and Sci-Hub stages failed; institutional decision is pending |
| `downloaded_vpn` | Valid PDF imported after institutional access |
| `downloaded_manual` | Valid PDF imported from another manual route |

Treat `progress.json` as machine state and `progress.csv` as the human-readable report. Do not hand-edit `progress.json` while the CLI is running.

## Finish

Report:

- counts by status
- output directory
- unresolved DOI list from `unresolved-dois.txt`
- the next action for `awaiting_institution` papers

Never claim a paper was downloaded unless the CLI or an equivalent check verified the PDF bytes.
