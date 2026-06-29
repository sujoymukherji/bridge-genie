# Implementation Guide

## Apps Script Files

| File | Purpose |
| --- | --- |
| `appsscript/appsscript.json` | Bound Apps Script manifest. |
| `appsscript/ScoringEngine.gs` | Pure Rubber Bridge scoring engine. |
| `appsscript/SheetService.gs` | Google Sheets setup, menu actions, ledger IO, and rendering. |

## Installing Into Google Sheets

1. Create a new Google Sheet.
2. Open `Extensions > Apps Script`.
3. Add the manifest content from `appsscript/appsscript.json`.
4. Add `ScoringEngine.gs`.
5. Add `SheetService.gs`.
6. Save the Apps Script project.
7. Run `setupWorkbook`.
8. Approve the requested Google permissions.
9. Reload the Sheet.

After reload, the menu `Bridge Score Genie` appears.

## Menu Actions

| Action | Function |
| --- | --- |
| Submit Deal | `submitDealFromSheet` |
| Undo Last Deal | `undoLastDeal` |
| Start New Rubber | `startNewRubber` |
| Validate / Recompute | `validateAndRecompute` |
| Clear Everything | `clearEverythingWithConfirmation` |
| Setup Workbook | `setupWorkbook` |

`setupWorkbook` is non-destructive. It refreshes headers, formatting, and validation while preserving ledger rows, configuration values, and any in-progress form entries. `clearEverythingWithConfirmation` is the only action that resets scorebook history.

## Sheet Input Cells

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

The script owns the sheet structure. If these cells change, update `INPUT_CELLS` in `SheetService.gs`, the workbook builder, and this document together.

## Source Of Truth

`Deals` is append-only. Undo marks the latest active deal as `Reversed = TRUE`; it does not delete the row. Recompute ignores reversed rows and rebuilds the active rubber state from the ledger.

## Testing

Local scoring tests run without Google APIs:

```powershell
node scripts/run-tests.js
```

These tests load `appsscript/ScoringEngine.gs` into a Node.js VM and verify representative made contracts, doubled penalties, game transitions, rubber bonuses, honors, and validation failures.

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
