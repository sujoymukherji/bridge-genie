# Bridge Score Genie Design

## Product Goal

Create a simple Google Sheets-native Contract Bridge scorebook that supports Rubber Bridge and Chicago Bridge scoring without installing an app, publishing a Marketplace add-on, or managing an Excel plugin. The workbook should feel like a familiar scorepad while Apps Script handles the scoring details.

## Confirmed MVP Decisions

| Decision | Choice |
| --- | --- |
| Runtime | Google Sheets with bound Apps Script |
| Main UI | `Rubber Entry` and `Chicago Entry` sheets |
| Sidebar | Not included in MVP |
| Honors | Toggleable, default `ON` |
| Rubbers | Multiple rubbers over time |
| Chicago | Standard four-deal sets with part-score carryover |
| Reset | Clear-all option with confirmation |
| Device support | Installable `onEdit` trigger through sheet action cells |
| Distribution | Copy/share a Google Sheet template |

## Workbook Tabs

| Tab | Role |
| --- | --- |
| `Rubber Entry` | User-facing form for Rubber deal input. |
| `Chicago Entry` | User-facing form for Chicago deal input. |
| `Rubber Scorepad` | Current rubber status, above-line totals, below-line totals, games, recent Rubber deals, and latest-deal score breakdown. |
| `Chicago Scorepad` | Chicago set totals, carryover part-scores, recent deals, latest-deal score breakdown, and set summaries. |
| `Rubber Deals` | Append-only Rubber source-of-truth ledger. |
| `Chicago Deals` | Append-only Chicago source-of-truth ledger. |
| `Rubbers` | Completed rubber summaries. |
| `Config` | Team names, honors mode, and scoring constants. |
| `Rules` | In-workbook scoring reference. |
| `Audit` | Operational log for setup, submit, undo, recompute, start new rubber, and clear-all actions. |

## User Flow

1. Player opens the shared Google Sheet.
2. Player enters contract details on `Rubber Entry` or `Chicago Entry`.
3. Player sets `Action` to `Submit Score`.
4. Installable `onEdit` trigger validates the input.
5. Script routes by entry sheet to the Rubber or Chicago scoring rule.
6. Script appends a row to `Rubber Deals` or `Chicago Deals`.
7. Script recomputes the relevant scorepad and latest-deal breakdown from non-reversed ledger rows.
8. Script refreshes `Rubber Scorepad` or `Chicago Scorepad`, plus `Rubbers` and `Audit` when relevant.
9. Script resets `Action` to `Ready` and writes the result to `Status`.

## Data Model

### Rubber Input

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

### Chicago Input

| Field | Example | Notes |
| --- | --- | --- |
| Set # | `1` | Positive integer; suggested from the latest active Chicago ledger row. |
| Deal # | `2` | Integer from `1` to `4`; suggested from the latest active Chicago ledger row. |
| Dealer | `E` | `N`, `E`, `S`, or `W`; suggested by rotating from the latest active dealer. |
| Declarer | `N` | `N`, `E`, `S`, or `W`. |
| Contract Level | `4` | Integer from `1` to `7`. |
| Strain | `Spades` | Clubs, Diamonds, Hearts, Spades, or No Trump. |
| Double Status | `Doubled` | Undoubled, Doubled, or Redoubled. |
| Tricks Taken | `10` | Integer from `0` to `13`. |
| Honors Team | `NS` | Optional; `None`, `NS`, or `EW`. |
| Honors Type | `None` | None, four trump honors, five trump honors, or four aces in NT. |
| Notes | `Deal 2` | Optional free text. |

### Action Cells

| Cell | Purpose |
| --- | --- |
| Rubber `B13`, Chicago `B16` | Action dropdown watched by the installable edit trigger. |
| Rubber `B14`, Chicago `B17` | Clear-all confirmation; must equal `CLEAR EVERYTHING`. |
| Rubber `B15`, Chicago `B18` | Status/result message for desktop and mobile users. |

### State

The Rubber scoring engine derives state from the Rubber ledger:

| State Field | Purpose |
| --- | --- |
| `rubberId` | Current rubber identifier. |
| `dealNumber` | Current deal sequence within rubber. |
| `gamesWon` | Games won by team. |
| `currentBelowLine` | Current game partials used to detect the next game. |
| `totalBelowLine` | Cumulative made-contract trick points. |
| `aboveLine` | Cumulative premiums, penalties, honors, and rubber bonuses. |
| `completed` | Whether the rubber has ended. |

Chicago scoring is stateful within each four-deal set:

| State Field | Purpose |
| --- | --- |
| `setNumber` | Current Chicago set identifier. |
| `dealNumber` | Counted deal number within the set, from `1` to `4`. |
| `dealer` | Direction used to derive fixed Chicago vulnerability. |
| `currentPartscore` | NS/EW part-scores that can carry forward and combine to complete game. |
| `total` | NS/EW set totals. |
| `completed` | Whether deal 4 has completed the set. |
| `winner` | Higher-scoring side after deal 4, or tie. |

Chicago sequence suggestions are derived from the latest non-reversed Chicago ledger row. Empty sheets start with blank fields, but blank sequence fields on submit default to set 1, deal 1, dealer N.

### Latest-Deal Breakdown

Both scorepads include a `Current Deal Breakdown` table with these columns:

| Column | Purpose |
| --- | --- |
| Component | Scoring component, such as contract points, overtricks, game bonus, or carryover. |
| Calculation | Human-readable arithmetic or rule trigger used for that component. |
| Points | Points contributed by that component. |
| Scored To | Team or side receiving the points, or `-` for explanatory rows. |
| Note | Beginner-facing explanation for that specific component. |

Breakdown rows are generated by the scoring engine while scoring or replaying deals. They are displayed for the latest active deal only and are not stored in ledger columns.

## Scoring Flow

```mermaid
flowchart TD
  A["User edits Action cell"] --> B["Installable onEdit trigger"]
  B --> C["Route selected action"]
  C --> D["Validate input or confirmation"]
  D --> E["Append or mutate mode ledger"]
  E --> F["Recompute relevant scorepad from ledger"]
  F --> G["Update scorepad and summaries"]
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
| Input cells | Update `RUBBER_INPUT_CELLS`, `CHICAGO_INPUT_CELLS`, workbook template, and user instructions together. |
| Action cells | Update `ACTION_CELLS`, trigger handler, workbook template, tests, and docs together. |
| Ledger columns | Update headers, append logic, recompute parser, tests, and docs together. |
| Score breakdown | Update scoring engine breakdown rows, scorepad renderer, workbook template, tests, and docs together. |
| Honors behavior | Update config defaults, validation, scoring engine, and rules docs together. |
| Multiple rubber behavior | Update recompute logic, `Rubbers` summary, and clear/start actions together. |
| Chicago carryover | Update set replay, next-deal suggestions, ledger parser, tests, and rules docs together. |

## Simplicity Choices

- Use a pure scoring function and a sheet service wrapper instead of scattering scoring formulas across tabs.
- Generate score explanations from the same pure scoring function instead of duplicating scoring logic in sheet formulas.
- Keep mode ledgers append-only so recompute and audit are reliable.
- Use fixed input cells for MVP so users have a stable form.
- Use installable edit triggers for device-consistent actions instead of mobile-unfriendly custom menus.
- Use separate mode sheets and ledgers instead of sparse mixed-mode tables.
- Avoid a sidebar until the sheet-native workflow proves insufficient.
- Avoid Marketplace packaging because sharing/copying a template is the desired deployment model.
