# Implementation Guide

## Apps Script Files

| File | Purpose |
| --- | --- |
| `appsscript/appsscript.json` | Bound Apps Script manifest. |
| `appsscript/ScoringEngine.gs` | Pure Rubber and Chicago scoring engine. |
| `appsscript/SheetService.gs` | Google Sheets setup, mode-aware menu actions, installable edit trigger, ledger IO, and rendering. |

## Installing Into Google Sheets

1. Create a new Google Sheet.
2. Open `Extensions > Apps Script`.
3. Add the manifest content from `appsscript/appsscript.json`.
4. Add `ScoringEngine.gs`.
5. Add `SheetService.gs`.
6. Save the Apps Script project.
7. Run `setupWorkbook`.
8. Approve the requested Google permissions.
9. Run `installActionTrigger`.
10. Approve the requested Google permissions.
11. Reload the Sheet.

After reload, the menu `Bridge Score Genie` appears. The `Rubber Entry` and `Chicago Entry` action cells also work from desktop and Android once the installable trigger is installed.

## Menu Actions

| Action | Function |
| --- | --- |
| Submit Rubber Score | `submitRubberScoreFromSheet` |
| Submit Chicago Score | `submitChicagoScoreFromSheet` |
| Undo Last Rubber Score | `undoLastRubberScore` |
| Undo Last Chicago Score | `undoLastChicagoScore` |
| Start New Rubber | `startNewRubber` |
| Validate / Recompute All | `validateAndRecompute` |
| Clear Everything | `clearEverythingWithConfirmation` |
| Install Edit Trigger | `installActionTrigger` |
| Setup Workbook | `setupWorkbook` |

`submitDealFromSheet` and `undoLastDeal` remain as backward-compatible aliases for Rubber actions. `setupWorkbook` is non-destructive. It refreshes headers, formatting, and validation while preserving ledger rows, configuration values, and any in-progress form entries. `clearEverythingWithConfirmation` is the only menu action that resets all scorebook history.

For menu-based clear-all, the script asks for a Yes/No confirmation and then requires typing `CLEAR EVERYTHING`. The sheet-native action flow requires typing the same phrase in the entry sheet's clear-confirmation cell before selecting `Clear Everything`.

## Sheet-Native Actions

The action-cell workflow is the primary device-consistent workflow. It works on desktop and mobile because an installable `onEdit` trigger watches one cell on each entry sheet instead of relying on custom menus.

| Sheet | Action | Clear Confirmation | Status |
| --- | --- | --- | --- |
| `Rubber Entry` | `B13` | `B14` | `B15` |
| `Chicago Entry` | `B16` | `B17` | `B18` |

Supported `B13` actions:

| Action | Behavior |
| --- | --- |
| `Ready` | Idle state; does nothing. |
| `Submit Score` | Scores the current form and appends to that mode's ledger. |
| `Undo Last` | Marks the latest active row for that mode as reversed and recomputes. |
| `Start New Rubber` | Rubber-only action that starts the next rubber while preserving history. |
| `Validate / Recompute` | Rebuilds that mode's scorepad state from the ledger. |
| `Clear Everything` | Clears the scorebook only if `B14` exactly equals `CLEAR EVERYTHING`. |

The trigger resets the relevant action cell to `Ready` after each action and writes success or error details into the relevant status cell.

## Rubber Input Cells

| Cell | Field |
| --- | --- |
| `B4` | Declaring Team |
| `B5` | Contract Level |
| `B6` | Strain |
| `B7` | Double Status |
| `B8` | Tricks Taken |
| `B9` | Honors Team |
| `B10` | Honors Type |
| `B11` | Notes |

## Chicago Input Cells

| Cell | Field |
| --- | --- |
| `B4` | Set # |
| `B5` | Deal # |
| `B6` | Dealer |
| `B7` | Declarer |
| `B8` | Contract Level |
| `B9` | Strain |
| `B10` | Double Status |
| `B11` | Tricks Taken |
| `B12` | Honors Team |
| `B13` | Honors Type |
| `B14` | Notes |

On an empty sheet these sequence fields start blank. If `Set #`, `Deal #`, or `Dealer` are blank when `Submit Score` runs, the script uses the next suggestion from the latest active Chicago ledger row, defaulting the first score to set 1, deal 1, dealer N. After each Chicago submission or undo, the script writes the next editable suggestion back to `B4:B6`.

The script owns the sheet structure. If these cells or action cells change, update `RUBBER_INPUT_CELLS`, `CHICAGO_INPUT_CELLS`, `ACTION_CELLS`, the workbook builder, and this document together.

## Source Of Truth

`Rubber Deals` and `Chicago Deals` are append-only. Undo marks the latest active row as `Reversed = TRUE`; it does not delete the row. Recompute ignores reversed rows and rebuilds scorepads from the relevant ledger. Chicago duplicate-deal validation also ignores reversed rows, so a corrected score can be submitted again for the same set and deal number.

## Score Breakdown Rendering

`ScoringEngine.gs` adds `breakdownRows` to each scored deal. Each row has `component`, `calculation`, `points`, `scoredTo`, and `note`. `SheetService.gs` renders those rows into the `Current Deal Breakdown` table on `Rubber Scorepad` and `Chicago Scorepad`.

The breakdown is intentionally derived, not persisted. Existing ledger rows can be replayed to produce the same explanations, and no ledger migration is required when explanation text changes.

## Testing

Local scoring tests run without Google APIs:

```powershell
node scripts/run-tests.js
```

These tests load `appsscript/ScoringEngine.gs` into a Node.js VM and verify representative Rubber made contracts, doubled penalties, game transitions, rubber bonuses, honors, Rubber breakdown rows, Chicago vulnerability, Chicago carryover part-score game completion, Chicago breakdown rows, final-deal part-score bonus, honors, next-deal suggestions, undo/resubmit behavior, and replay behavior. They also verify that the trigger and menu entrypoint functions load without syntax errors.

## Workbook Template Preview

The local template builder creates an `.xlsx` preview of the tab layout:

```powershell
node scripts/build-template.mjs
```

Output:

```text
outputs/bridge-score-genie-template.xlsx
```

The `.xlsx` preview does not contain a bound Apps Script. It is for layout review and can be imported into Google Sheets before binding the script.

## Future Enhancements

- Add an optional sidebar for faster entry after the sheet-native workflow is validated.
- Add printable rubber summaries.
- Add a dashboard for long-term team performance across rubbers.
- Add import/export of ledger rows between scorebooks.
- Add optional partnership rotation support for Chicago sets.
