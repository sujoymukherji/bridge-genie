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

function styleEntrySheet(sheet, mode) {
  const actionBlock = mode === "Chicago" ? "A16:B18" : "A13:B15";
  const statusCell = mode === "Chicago" ? "B18" : "B15";

  header(sheet.getRange("A3:B3"));
  body(sheet.getRange(mode === "Chicago" ? "A4:B14" : "A4:B11"));
  sheet.getRange(actionBlock).format = { fill: "#F6F8FA", borders: { preset: "outside", style: "thin", color: "#D7DEE8" } };
  sheet.getRange(statusCell).format.wrapText = true;
  sheet.getRange(statusCell).format.rowHeightPx = 56;
  sheet.getRange("D3:D12").format = { fill: "#F6F8FA", wrapText: true };
  sheet.freezePanes.freezeRows(3);
  sheet.getRange("A:A").format.columnWidthPx = 160;
  sheet.getRange("B:B").format.columnWidthPx = 260;
  sheet.getRange("D:D").format.columnWidthPx = 390;
}

function buildRubberEntry(sheet) {
  // Build a sheet-native Rubber entry form matching RUBBER_INPUT_CELLS.
  title(sheet, "A1:D1", "Bridge Score Genie - Rubber Entry");
  sheet.getRange("A3:B15").values = [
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
    ["Status", "Rubber ready. Use Action to score from desktop or mobile."],
  ];
  sheet.getRange("D3:D10").values = [
    ["Fill the Rubber fields, then set Action to Submit Score."],
    ["Rubber scoring tracks games, vulnerability, honors, and rubber bonuses."],
    ["Honor Mode defaults to ON in Config."],
    ["Undo Last reverses the latest active Rubber ledger row."],
    ["Start New Rubber preserves history and begins the next rubber."],
    ["Clear Everything requires typing CLEAR EVERYTHING first."],
    ["Status shows success or validation errors after each action."],
    ["Rubber Deals is the source of truth for this mode."],
  ];
  styleEntrySheet(sheet, "Rubber");
}

function buildChicagoEntry(sheet) {
  // Build a sheet-native Chicago entry form matching CHICAGO_INPUT_CELLS.
  title(sheet, "A1:D1", "Bridge Score Genie - Chicago Entry");
  sheet.getRange("A3:B18").values = [
    ["Field", "Value"],
    ["Set #", ""],
    ["Deal #", ""],
    ["Dealer", ""],
    ["Declarer", ""],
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
    ["Status", "Chicago ready. Use Action to score from desktop or mobile."],
  ];
  sheet.getRange("D3:D12").values = [
    ["Fill the Chicago fields, then set Action to Submit Score."],
    ["Set #, Deal #, and Dealer are editable suggestions after the first score."],
    ["If sequence fields are blank on submit, the script uses the next ledger suggestion."],
    ["Vulnerability is fixed by Chicago rules: deal 1 none, deals 2-3 dealer side, deal 4 both."],
    ["Part-scores carry within a set and can complete a game later."],
    ["Deal 4 awards 100 only for a made final part-score that does not complete game."],
    ["Undo Last reverses the latest active Chicago deal row."],
    ["Clear Everything requires typing CLEAR EVERYTHING first."],
    ["Status shows success or validation errors after each action."],
    ["Chicago Deals is the source of truth for this mode."],
  ];
  styleEntrySheet(sheet, "Chicago");
}

function styleScorepad(sheet, titleRange, headerRanges) {
  sheet.getRange(titleRange).format = {
    fill: "#1F4E79",
    font: { bold: true, color: "#FFFFFF", size: 14 },
  };
  for (const range of headerRanges) {
    header(sheet.getRange(range));
  }
  sheet.freezePanes.freezeRows(1);
  sheet.getRange("A:I").format.columnWidthPx = 150;
}

function buildBreakdownPlaceholder(sheet, startRow) {
  // Reserve the scorepad area that Apps Script fills with latest-deal explanations.
  title(sheet, `A${startRow}:E${startRow}`, "Current Deal Breakdown");
  sheet.getRange(`A${startRow + 1}:E${startRow + 1}`).values = [["Component", "Calculation", "Points", "Scored To", "Note"]];
  sheet.getRange(`A${startRow + 2}:E${startRow + 2}`).values = [["No scored deal yet", "", 0, "-", "Submit a score to see the current deal breakdown."]];
  header(sheet.getRange(`A${startRow + 1}:E${startRow + 1}`));
  body(sheet.getRange(`A${startRow + 2}:E${startRow + 2}`));
  sheet.getRange(`A${startRow + 2}:E${startRow + 2}`).format.wrapText = true;
  sheet.getRange(`C${startRow + 2}:C${startRow + 2}`).format.numberFormat = "#,##0";
  sheet.getRange(`A${startRow + 2}:E${startRow + 2}`).format.rowHeightPx = 52;
  sheet.getRange("E:E").format.columnWidthPx = 420;
}

const workbook = Workbook.create();
const rubberEntry = workbook.worksheets.add("Rubber Entry");
const chicagoEntry = workbook.worksheets.add("Chicago Entry");
const rubberScorepad = workbook.worksheets.add("Rubber Scorepad");
const chicagoScorepad = workbook.worksheets.add("Chicago Scorepad");
const rubberDeals = workbook.worksheets.add("Rubber Deals");
const chicagoDeals = workbook.worksheets.add("Chicago Deals");
const rubbers = workbook.worksheets.add("Rubbers");
const config = workbook.worksheets.add("Config");
const rules = workbook.worksheets.add("Rules");
const audit = workbook.worksheets.add("Audit");

buildRubberEntry(rubberEntry);
buildChicagoEntry(chicagoEntry);

// Build the current-rubber scorepad view.
title(rubberScorepad, "A1:E1", "Bridge Score Genie - Rubber Scorepad");
rubberScorepad.getRange("A3:E8").values = [
  ["Rubber ID", "R-0001", "", "Status", "In Progress"],
  ["Winner", "-", "", "Next Deal #", 1],
  ["", "Team A", "Team B", "", ""],
  ["Games Won", 0, 0, "", ""],
  ["Current Below Line", 0, 0, "", ""],
  ["Total Score", 0, 0, "", ""],
];
rubberScorepad.getRange("A10:C14").values = [
  ["Score Type", "Team A", "Team B"],
  ["Above Line", 0, 0],
  ["Below Line Total", 0, 0],
  ["Current Below Line", 0, 0],
  ["Grand Total", 0, 0],
];
rubberScorepad.getRange("A17:F17").values = [["Deal #", "Declarer", "Contract", "Tricks", "Score Side", "Deal Points"]];
buildBreakdownPlaceholder(rubberScorepad, 28);
body(rubberScorepad.getRange("A3:E8"));
body(rubberScorepad.getRange("A10:C14"));
styleScorepad(rubberScorepad, "A1:E1", ["A5:C5", "A10:C10", "A17:F17"]);
rubberScorepad.getRange("E:E").format.columnWidthPx = 420;

// Build the Chicago four-deal-set summary view.
title(chicagoScorepad, "A1:H1", "Bridge Score Genie - Chicago Scorepad");
chicagoScorepad.getRange("A3:H7").values = [
  ["Deals Scored", 0, "", "Sets", 0, "", "Completed Sets", 0],
  ["Overall NS", 0, "", "Overall EW", 0, "", "Leader", "-"],
  ["Current Set", 1, "", "Status", "In Progress", "", "Winner", "-"],
  ["Set Partscore NS", 0, "", "Set Partscore EW", 0, "", "", ""],
  ["Set Total NS", 0, "", "Set Total EW", 0, "", "", ""],
];
chicagoScorepad.getRange("A10:I10").values = [["Set", "Deal", "Dealer", "Declarer", "Contract", "Vulnerability", "Tricks", "NS Score", "EW Score"]];
buildBreakdownPlaceholder(chicagoScorepad, 21);
chicagoScorepad.getRange("A37:G37").values = [["Set", "Deals", "Status", "Winner", "NS Total", "EW Total", "Partscore Carryover"]];
body(chicagoScorepad.getRange("A3:H7"));
styleScorepad(chicagoScorepad, "A1:H1", ["A10:I10", "A37:G37"]);
chicagoScorepad.getRange("E:E").format.columnWidthPx = 420;

// Build the append-only Rubber deal ledger.
const rubberDealHeaders = [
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
rubberDeals.getRangeByIndexes(0, 0, 1, rubberDealHeaders.length).values = [rubberDealHeaders];
header(rubberDeals.getRangeByIndexes(0, 0, 1, rubberDealHeaders.length));
rubberDeals.freezePanes.freezeRows(1);
rubberDeals.getRange("A:AA").format.columnWidthPx = 130;

// Build the append-only Chicago deal ledger.
const chicagoDealHeaders = [
  "Timestamp",
  "Set #",
  "Deal #",
  "Dealer",
  "Declarer",
  "Declaring Side",
  "Vulnerability",
  "Level",
  "Strain",
  "Double Status",
  "Tricks Taken",
  "Required Tricks",
  "Made",
  "Score NS",
  "Score EW",
  "Contract Points",
  "Overtricks",
  "Penalty",
  "Insult",
  "Game Bonus",
  "Partscore Bonus",
  "Slam",
  "Honors Team",
  "Honors Type",
  "Honors",
  "Game Completed",
  "Set Completed",
  "Winner",
  "Partscore NS",
  "Partscore EW",
  "Total NS",
  "Total EW",
  "Notes",
  "Reversed",
];
chicagoDeals.getRangeByIndexes(0, 0, 1, chicagoDealHeaders.length).values = [chicagoDealHeaders];
header(chicagoDeals.getRangeByIndexes(0, 0, 1, chicagoDealHeaders.length));
chicagoDeals.freezePanes.freezeRows(1);
chicagoDeals.getRange("A:AH").format.columnWidthPx = 130;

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

// Build an in-workbook scoring reference for both modes.
title(rules, "A1:C1", "Bridge Score Genie Scoring Reference");
rules.getRange("A2:C18").values = [
  ["Mode", "Rule", "Notes"],
  ["Rubber", "100+ below-line points wins a game", "Current partials reset after each game"],
  ["Rubber", "Two games wins rubber", "Bonus is 700 if opponents have no game, otherwise 500"],
  ["Rubber", "Honors may score above the line", "Controlled by Config Honor Mode"],
  ["Chicago", "Each set has four counted deals", "Pass-out redeals are not entered as counted deals"],
  ["Chicago", "Vulnerability is preset by deal", "Deal 1 none; deals 2-3 dealer side; deal 4 both"],
  ["Chicago", "Part-scores carry within the set", "Carryover can combine with a later part-score to complete game"],
  ["Chicago", "Final part-score bonus is 100", "Only when deal 4 is made and does not complete game"],
  ["Minors", "20 per odd trick", "Clubs and Diamonds"],
  ["Majors", "30 per odd trick", "Hearts and Spades"],
  ["No Trump", "40 first odd trick, 30 later", "Undoubled overtricks score 30"],
  ["Doubled made", "Contract points x2", "Insult bonus 50"],
  ["Redoubled made", "Contract points x4", "Insult bonus 100"],
  ["Small slam", "500 not vulnerable, 750 vulnerable", "Bid and made"],
  ["Grand slam", "1000 not vulnerable, 1500 vulnerable", "Bid and made"],
  ["Source", "https://en.wikipedia.org/wiki/Bridge_scoring", "Scoring reference"],
  ["Source", "https://en.wikipedia.org/wiki/Chicago_(bridge_card_game)", "Chicago format reference"],
];
header(rules.getRange("A2:C2"));
body(rules.getRange("A3:C18"));
rules.getRange("A:C").format.wrapText = true;
rules.getRange("A:A").format.columnWidthPx = 170;
rules.getRange("B:B").format.columnWidthPx = 360;
rules.getRange("C:C").format.columnWidthPx = 430;

// Build operational audit tab.
audit.getRange("A1:C1").values = [["Timestamp", "Action", "Details"]];
header(audit.getRange("A1:C1"));
audit.freezePanes.freezeRows(1);
audit.getRange("A:A").format.columnWidthPx = 180;
audit.getRange("B:B").format.columnWidthPx = 180;
audit.getRange("C:C").format.columnWidthPx = 560;

for (const sheet of [rubberEntry, chicagoEntry, rubberScorepad, chicagoScorepad, rubberDeals, chicagoDeals, rubbers, config, rules, audit]) {
  sheet.showGridLines = false;
}

await fs.mkdir(outputDir, { recursive: true });

// Render representative tabs before export so layout regressions fail during local build.
for (const sheetName of ["Rubber Entry", "Chicago Entry", "Rubber Scorepad", "Chicago Scorepad", "Config", "Rules"]) {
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
