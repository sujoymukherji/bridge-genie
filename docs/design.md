# Bridge Score Genie Design

## Product Goal

Create a simple Google Sheets-native Rubber Bridge points calculator that players can use during play without installing an app, publishing a Marketplace add-on, or managing an Excel plugin. The workbook should feel like a familiar scorepad while Apps Script handles the scoring details.

## Confirmed MVP Decisions

| Decision | Choice |
| --- | --- |
| Runtime | Google Sheets with bound Apps Script |
| Main UI | `Enter Deal` sheet |
| Sidebar | Not included in MVP |
| Honors | Toggleable, default `ON` |
| Rubbers | Multiple rubbers over time |
| Reset | Clear-all option with confirmation |
| Device support | Installable `onEdit` trigger through sheet action cells |
| Distribution | Copy/share a Google Sheet template |

## Workbook Tabs

| Tab | Role |
| --- | --- |
| `Enter Deal` | User-facing form for deal input. |
| `Scorepad` | Current rubber status, above-line totals, below-line totals, games, and recent deals. |
| `Deals` | Append-only source-of-truth ledger. |
| `Rubbers` | Completed rubber summaries. |
| `Config` | Team names, honors mode, and scoring constants. |
| `Rules` | In-workbook scoring reference. |
| `Audit` | Operational log for setup, submit, undo, recompute, start new rubber, and clear-all actions. |

## User Flow

1. Player opens the shared Google Sheet.
2. Player enters contract details on `Enter Deal`.
3. Player sets `Action` to `Submit Deal`.
4. Installable `onEdit` trigger validates the input.
5. Script scores the deal using the pure scoring engine.
6. Script appends a row to `Deals`.
7. Script recomputes the active rubber from non-reversed ledger rows.
8. Script refreshes `Scorepad`, `Rubbers`, and `Audit`.
9. Script resets `Action` to `Ready` and writes the result to `Status`.

## Data Model

### Deal Input

| Field | Example | Notes |
| --- | --- | --- |
| Rubber ID | `R-0001` | Assigned by the script. |
| Declaring Team | `Team A` | Uses team names from `Config`. |
| Contract Level | `4` | Integer from `1` to `7`. |
| Strain | `Hearts` | Clubs, Diamonds, Hearts, Spades, or No Trump. |
| Double Status | `Undoubled` | Undoubled, Doubled, or Redoubled. |
| Tricks Taken | `10` | Integer from `0` to `13`. |
| Honors Team | `Team A` | Optional. |
| Honors Type | `None` | None, four trump honors, five trump honors, or four aces in NT. |
| Notes | `Made exactly` | Optional free text. |

### Action Cells

| Cell | Purpose |
| --- | --- |
| `B13` | Action dropdown watched by the installable edit trigger. |
| `B14` | Clear-all confirmation; must equal `CLEAR EVERYTHING`. |
| `B15` | Status/result message for desktop and mobile users. |

### State

The scoring engine derives state from the ledger:

| State Field | Purpose |
| --- | --- |
| `rubberId` | Current rubber identifier. |
| `dealNumber` | Current deal sequence within rubber. |
| `gamesWon` | Games won by team. |
| `currentBelowLine` | Current game partials used to detect the next game. |
| `totalBelowLine` | Cumulative made-contract trick points. |
| `aboveLine` | Cumulative premiums, penalties, honors, and rubber bonuses. |
| `completed` | Whether the rubber has ended. |

## Scoring Flow

```mermaid
flowchart TD
  A["User edits Action cell"] --> B["Installable onEdit trigger"]
  B --> C["Route selected action"]
  C --> D["Validate input or confirmation"]
  D --> E["Append or mutate ledger"]
  E --> F["Recompute active rubber from ledger"]
  F --> G["Update Scorepad and Rubbers"]
  G --> H["Reset Action and write Status"]
  H --> I["Write audit event"]
```

## Implementation Impact Analysis

This is a net-new workspace implementation. There is no existing application code or Git repository to preserve, so the change creates a new source layout rather than refactoring existing files.

Future code changes should consider these impact areas:

| Change Area | Impact |
| --- | --- |
| Scoring rules | Update `appsscript/ScoringEngine.gs`, tests, and `docs/rubber-bridge-rules.md` together. |
| Sheet layout | Update `appsscript/SheetService.gs`, `scripts/build-template.mjs`, and setup docs together. |
| Input cells | Update `INPUT_CELLS`, workbook template, and user instructions together. |
| Action cells | Update `ACTION_CELLS`, trigger handler, workbook template, tests, and docs together. |
| Ledger columns | Update headers, append logic, recompute parser, tests, and docs together. |
| Honors behavior | Update config defaults, validation, scoring engine, and rules docs together. |
| Multiple rubber behavior | Update recompute logic, `Rubbers` summary, and clear/start actions together. |

## Simplicity Choices

- Use a pure scoring function and a sheet service wrapper instead of scattering scoring formulas across tabs.
- Keep `Deals` append-only so recompute and audit are reliable.
- Use fixed input cells for MVP so users have a stable form.
- Use installable edit triggers for device-consistent actions instead of mobile-unfriendly custom menus.
- Avoid a sidebar until the sheet-native workflow proves insufficient.
- Avoid Marketplace packaging because sharing/copying a template is the desired deployment model.
