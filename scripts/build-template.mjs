import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, "..");
const outputDir = path.join(projectRoot, "outputs");
const outputPath = path.join(outputDir, "bridge-score-genie-template.xlsx");

function title(sheet, range, text) {
  const titleRange = sheet.getRange(range);
  titleRange.merge();
  titleRange.values = [[text]];
  titleRange.format = {
    fill: "#1F4E79",
    font: { bold: true, color: "#FFFFFF", size: 14 },
  };
}

function header(range) {
  range.format = {
    fill: "#D9EAF7",
    font: { bold: true, color: "#000000" },
    borders: { preset: "outside", style: "thin", color: "#B8C7D9" },
  };
}

function body(range) {
  range.format = {
    borders: { preset: "outside", style: "thin", color: "#D7DEE8" },
  };
}

const workbook = Workbook.create();
const enterDeal = workbook.worksheets.add("Enter Deal");
const scorepad = workbook.worksheets.add("Scorepad");
const deals = workbook.worksheets.add("Deals");
const rubbers = workbook.worksheets.add("Rubbers");
const config = workbook.worksheets.add("Config");
const rules = workbook.worksheets.add("Rules");
const audit = workbook.worksheets.add("Audit");

// Build a sheet-native entry form matching INPUT_CELLS in SheetService.gs.
title(enterDeal, "A1:D1", "Bridge Score Genie - Enter Deal");
enterDeal.getRange("A3:B15").values = [
  ["Field", "Value"],
  ["Declaring Team", ""],
  ["Contract Level", ""],
  ["Strain", ""],
  ["Double Status", ""],
  ["Tricks Taken", ""],
  ["Honors Team", "None"],
  ["Honors Type", "None"],
  ["Notes", ""],
  ["", ""],
  ["Action", "Ready"],
  ["Clear Confirmation", ""],
  ["Status", "Workbook ready. Use Action to score from desktop or mobile."],
];
enterDeal.getRange("D3:D10").values = [
  ["Fill the deal fields, then set Action to Submit Deal."],
  ["The installable edit trigger makes Action work on desktop and mobile."],
  ["Honor Mode defaults to ON in Config."],
  ["Undo Last Deal reverses the latest active ledger row."],
  ["Start New Rubber preserves history and begins the next rubber."],
  ["Clear Everything requires typing CLEAR EVERYTHING first."],
  ["Status shows success or validation errors after each action."],
  ["The Deals sheet is the source of truth."],
];
header(enterDeal.getRange("A3:B3"));
body(enterDeal.getRange("A4:B11"));
enterDeal.getRange("A13:B15").format = { fill: "#F6F8FA", borders: { preset: "outside", style: "thin", color: "#D7DEE8" } };
enterDeal.getRange("B15").format.wrapText = true;
enterDeal.getRange("D3:D10").format = { fill: "#F6F8FA", wrapText: true };
enterDeal.freezePanes.freezeRows(3);
enterDeal.getRange("A:A").format.columnWidthPx = 160;
enterDeal.getRange("B:B").format.columnWidthPx = 180;
enterDeal.getRange("D:D").format.columnWidthPx = 360;

// Build the current-rubber scorepad view.
title(scorepad, "A1:E1", "Bridge Score Genie - Current Rubber");
scorepad.getRange("A3:E8").values = [
  ["Rubber ID", "R-0001", "", "Status", "In Progress"],
  ["Winner", "-", "", "Next Deal #", 1],
  ["", "Team A", "Team B", "", ""],
  ["Games Won", 0, 0, "", ""],
  ["Current Below Line", 0, 0, "", ""],
  ["Total Score", 0, 0, "", ""],
];
scorepad.getRange("A10:C14").values = [
  ["Score Type", "Team A", "Team B"],
  ["Above Line", 0, 0],
  ["Below Line Total", 0, 0],
  ["Current Below Line", 0, 0],
  ["Grand Total", 0, 0],
];
scorepad.getRange("A17:F17").values = [["Deal #", "Declarer", "Contract", "Tricks", "Score Side", "Deal Points"]];
header(scorepad.getRange("A5:C5"));
header(scorepad.getRange("A10:C10"));
header(scorepad.getRange("A17:F17"));
body(scorepad.getRange("A3:E8"));
body(scorepad.getRange("A10:C14"));
scorepad.freezePanes.freezeRows(1);
scorepad.getRange("A:F").format.columnWidthPx = 150;

// Build the append-only deal ledger.
const dealHeaders = [
  "Timestamp",
  "Rubber ID",
  "Deal #",
  "Declaring Team",
  "Level",
  "Strain",
  "Double Status",
  "Tricks Taken",
  "Required Tricks",
  "Made",
  "Vulnerable",
  "Score Side",
  "Below Line",
  "Overtricks",
  "Penalty",
  "Insult",
  "Slam",
  "Honors Team",
  "Honors Type",
  "Honors",
  "Rubber Bonus",
  "Game Completed",
  "Rubber Completed",
  "Total Team A",
  "Total Team B",
  "Notes",
  "Reversed",
];
deals.getRangeByIndexes(0, 0, 1, dealHeaders.length).values = [dealHeaders];
header(deals.getRangeByIndexes(0, 0, 1, dealHeaders.length));
deals.freezePanes.freezeRows(1);
deals.getRange("A:AA").format.columnWidthPx = 130;

// Build the rubber summary tab.
rubbers.getRange("A1:H1").values = [["Rubber ID", "Status", "Winner", "Games Team A", "Games Team B", "Total Team A", "Total Team B", "Updated At"]];
header(rubbers.getRange("A1:H1"));
rubbers.freezePanes.freezeRows(1);
rubbers.getRange("A:H").format.columnWidthPx = 140;

// Build workbook configuration with honors defaulted on.
config.getRange("A1:B8").values = [
  ["Setting", "Value"],
  ["Team A Name", "Team A"],
  ["Team B Name", "Team B"],
  ["Current Rubber ID", "R-0001"],
  ["Honor Mode", "ON"],
  ["Fast Rubber Bonus", 700],
  ["Slow Rubber Bonus", 500],
  ["Game Threshold", 100],
];
header(config.getRange("A1:B1"));
body(config.getRange("A2:B8"));
config.freezePanes.freezeRows(1);
config.getRange("A:B").format.columnWidthPx = 180;

// Build an in-workbook scoring reference.
title(rules, "A1:C1", "Rubber Bridge Scoring Reference");
rules.getRange("A2:C14").values = [
  ["Topic", "Rule", "Notes"],
  ["Game", "100+ below-line points wins a game", "Current partials reset after each game"],
  ["Rubber", "Two games wins rubber", "Bonus is 700 if opponents have no game, otherwise 500"],
  ["Minors", "20 per odd trick", "Clubs and Diamonds"],
  ["Majors", "30 per odd trick", "Hearts and Spades"],
  ["No Trump", "40 first odd trick, 30 later", "Undoubled overtricks score 30"],
  ["Doubled made", "Contract points x2 below line", "Insult bonus 50 above line"],
  ["Redoubled made", "Contract points x4 below line", "Insult bonus 100 above line"],
  ["Small slam", "500 not vulnerable, 750 vulnerable", "Bid and made"],
  ["Grand slam", "1000 not vulnerable, 1500 vulnerable", "Bid and made"],
  ["Honors", "100 for four trump honors, 150 for five", "150 for four aces at No Trump"],
  ["Source", "https://en.wikipedia.org/wiki/Bridge_scoring", "Scoring reference"],
  ["Source", "https://en.wikipedia.org/wiki/Rubber_bridge", "Rubber format reference"],
];
header(rules.getRange("A2:C2"));
body(rules.getRange("A3:C14"));
rules.getRange("A:C").format.wrapText = true;
rules.getRange("A:A").format.columnWidthPx = 170;
rules.getRange("B:C").format.columnWidthPx = 340;

// Build operational audit tab.
audit.getRange("A1:C1").values = [["Timestamp", "Action", "Details"]];
header(audit.getRange("A1:C1"));
audit.freezePanes.freezeRows(1);
audit.getRange("A:A").format.columnWidthPx = 180;
audit.getRange("B:B").format.columnWidthPx = 180;
audit.getRange("C:C").format.columnWidthPx = 520;

for (const sheet of [enterDeal, scorepad, deals, rubbers, config, rules, audit]) {
  sheet.showGridLines = false;
}

await fs.mkdir(outputDir, { recursive: true });

// Render representative tabs before export so layout regressions fail during local build.
for (const sheetName of ["Enter Deal", "Scorepad", "Config", "Rules"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `${sheetName.toLowerCase().replaceAll(" ", "-")}.png`), new Uint8Array(await preview.arrayBuffer()));
}

const formulaErrors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 50 },
  maxChars: 2000,
});
console.log(formulaErrors.ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(`Saved ${outputPath}`);
