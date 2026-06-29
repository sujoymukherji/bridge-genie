# Bridge Score Genie

Bridge Score Genie is a Google Sheets-native Rubber Bridge scorebook. The sheet is the main user interface: players enter one deal at a time on the `Enter Deal` tab, and a bound Apps Script validates the hand, applies Rubber Bridge scoring rules, appends to the deal ledger, and refreshes the scorepad.

## MVP Scope

- Sheet-native deal entry, with no sidebar dependency.
- Honors mode toggle, defaulted to `ON`.
- Multiple rubbers over time.
- Undo last deal by marking the ledger row reversed.
- Clear-all action for starting fresh.
- Installable `onEdit` trigger for the same action-cell flow on desktop and Android.
- Two-step clear-all confirmation from the sheet-native action flow.
- Recompute action that rebuilds the scorebook from the append-only ledger.
- Local scoring tests for the Rubber Bridge rules engine.
- Local `.xlsx` workbook template preview for the Google Sheets tab layout.
- Non-destructive setup refresh; only `Clear Everything` wipes scorebook history.

## Project Layout

| Path | Purpose |
| --- | --- |
| `appsscript/` | Google Apps Script source files to bind to a Google Sheet. |
| `scripts/run-tests.js` | Local test runner for the scoring engine. |
| `scripts/build-template.mjs` | Builds a local `.xlsx` preview/template of the sheet layout. |
| `docs/design.md` | Product design, data model, scoring flow, and impact analysis. |
| `docs/implementation.md` | Google Sheets setup and Apps Script implementation notes. |
| `docs/rubber-bridge-rules.md` | Rubber Bridge scoring rules captured for this implementation. |

## Quick Start

1. Create a new Google Sheet named `Bridge Score Genie`.
2. Open `Extensions > Apps Script`.
3. Copy the files from `appsscript/` into the bound Apps Script project.
4. Save the script project and run `setupWorkbook` once.
5. Run `installActionTrigger` once.
6. Return to the Sheet and reload it.
7. Use the `Action` cell on `Enter Deal` to submit deals, recompute, undo, start a new rubber, or clear everything.

The first trigger install will ask for Google authorization because the bound script edits the spreadsheet after user edits.

`Setup Workbook` is safe to rerun as a structure refresh. It preserves existing ledger rows, config values, and in-progress form entries. Use `Clear Everything` only when you intentionally want a fresh scorebook.

## Desktop And Android Use

The primary workflow is the `Enter Deal` sheet:

1. Fill `B4:B11`.
2. Set `B13` to an action such as `Submit Deal`.
3. Read the result in `B15`.

For `Clear Everything`, first type `CLEAR EVERYTHING` in `B14`, then set `B13` to `Clear Everything`. The desktop menu remains available as a convenience, but the action-cell workflow is the device-consistent path.

## Local Verification

Use the bundled Node.js runtime or any modern Node.js runtime:

```powershell
node scripts/run-tests.js
```

To build the local workbook preview:

```powershell
node scripts/build-template.mjs
```

The generated workbook is written to `outputs/bridge-score-genie-template.xlsx`.

## Important Design Choice

The `Deals` sheet is the source of truth. The scorepad is rebuilt from the ledger, which makes undo, validation, and future rule adjustments safer than relying on fragile cross-sheet formulas.
