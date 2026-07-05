# Apps Script Source

Copy these files into a bound Google Apps Script project attached to a Google Sheet:

1. `appsscript.json`
2. `ScoringEngine.gs`
3. `SheetService.gs`

Run `setupWorkbook` once after copying the files. Run `installActionTrigger` once after setup to enable the entry-sheet action-cell workflow on desktop and mobile.

Then reload the Sheet. The `Bridge Score Genie` menu remains available on desktop, but the `Action` cells on `Rubber Entry` and `Chicago Entry` are the primary cross-device workflow.

The source is split so `ScoringEngine.gs` can be tested locally without Google APIs.
The scoring engine also generates latest-deal breakdown rows that `SheetService.gs` renders on the scorepads.
