# Apps Script Source

Copy these files into a bound Google Apps Script project attached to a Google Sheet:

1. `appsscript.json`
2. `ScoringEngine.gs`
3. `SheetService.gs`

Run `setupWorkbook` once after copying the files. Then reload the Sheet and use the `Bridge Score Genie` menu.

The source is split so `ScoringEngine.gs` can be tested locally without Google APIs.

