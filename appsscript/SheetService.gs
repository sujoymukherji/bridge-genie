var SHEETS = {
  RUBBER_ENTRY: "Rubber Entry",
  CHICAGO_ENTRY: "Chicago Entry",
  RUBBER_SCOREPAD: "Rubber Scorepad",
  CHICAGO_SCOREPAD: "Chicago Scorepad",
  RUBBER_DEALS: "Rubber Deals",
  CHICAGO_RESULTS: "Chicago Deals",
  RUBBERS: "Rubbers",
  CONFIG: "Config",
  RULES: "Rules",
  AUDIT: "Audit",
};

var RUBBER_INPUT_CELLS = {
  declaringTeam: "B4",
  level: "B5",
  strain: "B6",
  doubleStatus: "B7",
  tricksTaken: "B8",
  honorsTeam: "B9",
  honorsType: "B10",
  notes: "B11",
};

var CHICAGO_INPUT_CELLS = {
  setNumber: "B4",
  dealNumber: "B5",
  dealer: "B6",
  declarer: "B7",
  level: "B8",
  strain: "B9",
  doubleStatus: "B10",
  tricksTaken: "B11",
  honorsTeam: "B12",
  honorsType: "B13",
  notes: "B14",
};

var ACTION_CELLS = {
  RUBBER: {
    action: "B13",
    clearConfirmation: "B14",
    status: "B15",
    block: "A13:B15",
  },
  CHICAGO: {
    action: "B16",
    clearConfirmation: "B17",
    status: "B18",
    block: "A16:B18",
  },
};

var ACTION_VALUES = {
  RUBBER: ["Ready", "Submit Score", "Undo Last", "Start New Rubber", "Validate / Recompute", "Clear Everything"],
  CHICAGO: ["Ready", "Submit Score", "Undo Last", "Validate / Recompute", "Clear Everything"],
};

var CLEAR_CONFIRMATION_TEXT = "CLEAR EVERYTHING";

var RUBBER_DEAL_HEADERS = [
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

var CHICAGO_RESULT_HEADERS = [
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

var SCORING_MODES = {
  RUBBER: {
    key: "RUBBER",
    label: "Rubber",
    entrySheet: SHEETS.RUBBER_ENTRY,
    scorepadSheet: SHEETS.RUBBER_SCOREPAD,
    ledgerSheet: SHEETS.RUBBER_DEALS,
  },
  CHICAGO: {
    key: "CHICAGO",
    label: "Chicago",
    entrySheet: SHEETS.CHICAGO_ENTRY,
    scorepadSheet: SHEETS.CHICAGO_SCOREPAD,
    ledgerSheet: SHEETS.CHICAGO_RESULTS,
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Bridge Score Genie")
    .addItem("Submit Rubber Score", "submitRubberScoreFromSheet")
    .addItem("Submit Chicago Score", "submitChicagoScoreFromSheet")
    .addSeparator()
    .addItem("Undo Last Rubber Score", "undoLastRubberScore")
    .addItem("Undo Last Chicago Score", "undoLastChicagoScore")
    .addItem("Start New Rubber", "startNewRubber")
    .addSeparator()
    .addItem("Validate / Recompute All", "validateAndRecompute")
    .addItem("Clear Everything", "clearEverythingWithConfirmation")
    .addSeparator()
    .addItem("Install Edit Trigger", "installActionTrigger")
    .addItem("Setup Workbook", "setupWorkbook")
    .addToUi();
}

function setupWorkbook() {
  initializeWorkbook_(false);
  validateAndRecomputeAll_();
  setActionStatus_("RUBBER", "Workbook ready. Use Action to score Rubber from desktop or mobile.");
  setActionStatus_("CHICAGO", "Workbook ready. Use Action to score Chicago from desktop or mobile.");
  logAudit_("Setup Workbook", "Workbook structure initialized or refreshed without clearing ledger data.");
}

function installActionTrigger() {
  var spreadsheet = SpreadsheetApp.getActive();

  // Replace older copies of the trigger so each edit runs the handler once.
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === "handleSheetEdit") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger("handleSheetEdit").forSpreadsheet(spreadsheet).onEdit().create();
  setActionStatus_("RUBBER", "Edit trigger installed. Use the Action cell on desktop or mobile.");
  setActionStatus_("CHICAGO", "Edit trigger installed. Use the Action cell on desktop or mobile.");
  logAudit_("Install Edit Trigger", "Installed handleSheetEdit onEdit trigger.");
}

function installMobileTrigger() {
  // Backward-friendly alias for users who remember the earlier mobile wording.
  installActionTrigger();
}

function handleSheetEdit(event) {
  if (!event || !event.range) {
    return;
  }

  // Route only action-cell edits from known entry sheets.
  var range = event.range;
  var sheet = range.getSheet();
  var mode = getModeForEntrySheet_(sheet.getName());
  if (!mode || range.getA1Notation() !== getActionCells_(mode.key).action) {
    return;
  }

  var action = String(event.value || range.getValue() || "").trim();
  if (!action || action === "Ready") {
    return;
  }

  runActionCellCommand_(mode.key, action);
}

function submitDealFromSheet() {
  // Backward-compatible alias for the earlier Rubber-only implementation.
  submitRubberScoreFromSheet();
}

function undoLastDeal() {
  // Backward-compatible alias for the earlier Rubber-only implementation.
  undoLastRubberScore();
}

function submitRubberScoreFromSheet() {
  runMenuAction_("RUBBER", "Submit Rubber Score", submitRubberScore_);
}

function submitChicagoScoreFromSheet() {
  runMenuAction_("CHICAGO", "Submit Chicago Score", submitChicagoScore_);
}

function undoLastRubberScore() {
  runMenuAction_("RUBBER", "Undo Last Rubber Score", undoLastRubberScore_);
}

function undoLastChicagoScore() {
  runMenuAction_("CHICAGO", "Undo Last Chicago Score", undoLastChicagoScore_);
}

function startNewRubber() {
  runMenuAction_("RUBBER", "Start New Rubber", startNewRubber_);
}

function validateAndRecompute() {
  try {
    var message = executeLockedAction_(validateAndRecomputeAll_);
    setActionStatus_("RUBBER", message);
    setActionStatus_("CHICAGO", message);
  } catch (error) {
    setActionStatus_("RUBBER", "Validate / Recompute failed: " + error.message);
    setActionStatus_("CHICAGO", "Validate / Recompute failed: " + error.message);
    SpreadsheetApp.getUi().alert("Validate / Recompute failed: " + error.message);
    throw error;
  }
}

function clearEverythingWithConfirmation() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.alert(
    "Clear Everything",
    "This will clear all Rubber and Chicago scores, summaries, and audit entries. Continue?",
    ui.ButtonSet.YES_NO
  );
  if (response !== ui.Button.YES) {
    return;
  }

  // Require a typed phrase as the second clear-all step for desktop menu users.
  var prompt = ui.prompt(
    "Clear Everything",
    "Type " + CLEAR_CONFIRMATION_TEXT + " to confirm.",
    ui.ButtonSet.OK_CANCEL
  );
  if (prompt.getSelectedButton() !== ui.Button.OK || String(prompt.getResponseText() || "").trim() !== CLEAR_CONFIRMATION_TEXT) {
    ui.alert("Clear Everything cancelled.");
    return;
  }

  runMenuAction_("RUBBER", "Clear Everything", clearEverything_);
  setActionStatus_("CHICAGO", "Workbook data cleared.");
}

function initializeWorkbook_(resetData) {
  var spreadsheet = SpreadsheetApp.getActive();

  // Create all sheets before formatting so cross-sheet actions have stable targets.
  Object.keys(SHEETS).forEach(function (key) {
    getOrCreateSheet_(spreadsheet, SHEETS[key]);
  });

  setupConfigSheet_(spreadsheet, resetData);
  setupRubberEntrySheet_(spreadsheet, resetData);
  setupChicagoEntrySheet_(spreadsheet, resetData);
  setupRubberDealsSheet_(spreadsheet, resetData);
  setupChicagoResultsSheet_(spreadsheet, resetData);
  setupRubbersSheet_(spreadsheet, resetData);
  setupRulesSheet_(spreadsheet);
  setupAuditSheet_(spreadsheet, resetData);
}

function runMenuAction_(modeKey, label, actionFunction) {
  try {
    var message = executeLockedAction_(actionFunction);
    setActionStatus_(modeKey, message);
  } catch (error) {
    setActionStatus_(modeKey, label + " failed: " + error.message);
    SpreadsheetApp.getUi().alert(label + " failed: " + error.message);
    throw error;
  }
}

function executeLockedAction_(actionFunction) {
  var lock = LockService.getDocumentLock();
  lock.waitLock(10000);

  // Serialize sheet mutations so desktop and mobile edits cannot overlap.
  try {
    return actionFunction();
  } finally {
    lock.releaseLock();
  }
}

function runActionCellCommand_(modeKey, action) {
  try {
    setActionStatus_(modeKey, "Running: " + action);
    var message = executeLockedAction_(function () {
      return performActionCellCommand_(modeKey, action);
    });
    resetActionCell_(modeKey);
    setActionStatus_(modeKey, message);
  } catch (error) {
    resetActionCell_(modeKey);
    setActionStatus_(modeKey, "Action failed: " + error.message);
    logAudit_("Action Failed", SCORING_MODES[modeKey].label + " " + action + ": " + error.message);
  }
}

function performActionCellCommand_(modeKey, action) {
  var normalizedAction = normalizeAction_(action);

  // Route sheet-native actions through mode-specific scorebook functions.
  if (normalizedAction === "submit") {
    return modeKey === "RUBBER" ? submitRubberScore_() : submitChicagoScore_();
  }
  if (normalizedAction === "undo") {
    return modeKey === "RUBBER" ? undoLastRubberScore_() : undoLastChicagoScore_();
  }
  if (normalizedAction === "startNewRubber" && modeKey === "RUBBER") {
    return startNewRubber_();
  }
  if (normalizedAction === "validate") {
    return modeKey === "RUBBER" ? validateRubberAndRecompute_() : validateChicagoAndRecompute_();
  }
  if (normalizedAction === "clear") {
    return clearEverythingFromActionCell_(modeKey);
  }
  throw new Error("Unsupported " + SCORING_MODES[modeKey].label + " action: " + action + ".");
}

function normalizeAction_(action) {
  if (action === "Submit Score" || action === "Submit Deal" || action === "Submit Result") {
    return "submit";
  }
  if (action === "Undo Last" || action === "Undo Last Deal" || action === "Undo Last Result") {
    return "undo";
  }
  if (action === "Start New Rubber") {
    return "startNewRubber";
  }
  if (action === "Validate / Recompute") {
    return "validate";
  }
  if (action === "Clear Everything") {
    return "clear";
  }
  return "";
}

function clearEverythingFromActionCell_(modeKey) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SCORING_MODES[modeKey].entrySheet);
  var actionCells = getActionCells_(modeKey);
  var confirmation = String(sheet.getRange(actionCells.clearConfirmation).getValue() || "").trim();
  if (confirmation !== CLEAR_CONFIRMATION_TEXT) {
    throw new Error("Type " + CLEAR_CONFIRMATION_TEXT + " in " + actionCells.clearConfirmation + " before clearing everything.");
  }
  sheet.getRange(actionCells.clearConfirmation).clearContent();
  return clearEverything_();
}

function clearEverything_() {
  // Clear owned data sheets and return both scoring modes to their initial state.
  initializeWorkbook_(true);
  renderRubberScorepad_(BridgeScoring.createInitialState("R-0001"));
  renderChicagoScorepad_(BridgeScoring.replayChicagoDeals([], getConfig_()));
  setActionStatus_("RUBBER", "Workbook data cleared.");
  setActionStatus_("CHICAGO", "Workbook data cleared.");
  logAudit_("Clear Everything", "Workbook data cleared.");
  return "Workbook data cleared.";
}

function submitRubberScore_() {
  var spreadsheet = SpreadsheetApp.getActive();
  var config = getConfig_();
  var currentRubberId = getCurrentRubberId_();
  var activeDeals = readRubberDealsForRubber_(currentRubberId);
  var state = BridgeScoring.replayRubberDeals(activeDeals, currentRubberId, config);

  // Read the form after replay so we can reject submissions against completed rubbers.
  var input = readRubberInput_(spreadsheet);
  var result = BridgeScoring.scoreRubberDeal(input, state, config);

  appendRubberDealRow_(result.dealScore);
  renderRubberScorepad_(result.state);
  updateRubbers_(result.state);
  clearRubberInput_(spreadsheet);
  logAudit_("Submit Rubber Score", "Deal " + result.dealScore.dealNumber + " scored for " + result.dealScore.scoreSide + ".");
  return "Rubber deal " + result.dealScore.dealNumber + " scored for " + result.dealScore.scoreSide + ".";
}

function submitChicagoScore_() {
  var spreadsheet = SpreadsheetApp.getActive();
  var config = getConfig_();
  var activeDeals = readChicagoDeals_();
  var input = resolveChicagoInputDefaults_(readChicagoInput_(spreadsheet), activeDeals);
  assertUniqueChicagoDeal_(activeDeals, input);
  var replayedState = BridgeScoring.replayChicagoDeals(activeDeals, config);
  var setState = replayedState.sets[String(input.setNumber)] || BridgeScoring.createInitialChicagoSetState(input.setNumber);
  var result = BridgeScoring.scoreChicagoDeal(input, setState, config);

  // Chicago carries part-scores within each four-deal set, so render from replayed ledger state.
  appendChicagoDealRow_(result.dealScore);
  var updatedDeals = readChicagoDeals_();
  renderChicagoScorepad_(BridgeScoring.replayChicagoDeals(updatedDeals, config));
  clearChicagoInput_(spreadsheet, BridgeScoring.suggestNextChicagoDeal(updatedDeals));
  logAudit_("Submit Chicago Score", "Set " + result.dealScore.setNumber + ", deal " + result.dealScore.dealNumber + " scored.");
  return "Chicago set " + result.dealScore.setNumber + ", deal " + result.dealScore.dealNumber + " scored. NS " + result.dealScore.scoreForNS + ", EW " + result.dealScore.scoreForEW + ".";
}

function undoLastRubberScore_() {
  var dealsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBER_DEALS);
  var currentRubberId = getCurrentRubberId_();
  var lastRow = findLastActiveRubberDealRow_(dealsSheet, currentRubberId);
  if (!lastRow) {
    throw new Error("No active Rubber deal found for the current rubber.");
  }

  // Mark the row reversed instead of deleting it so the audit trail stays intact.
  dealsSheet.getRange(lastRow, RUBBER_DEAL_HEADERS.indexOf("Reversed") + 1).setValue(true);
  validateRubberAndRecompute_();
  logAudit_("Undo Last Rubber Score", "Reversed Rubber ledger row " + lastRow + ".");
  return "Reversed the latest active Rubber deal for " + currentRubberId + ".";
}

function undoLastChicagoScore_() {
  var resultsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CHICAGO_RESULTS);
  var lastRow = findLastActiveChicagoResultRow_(resultsSheet);
  if (!lastRow) {
    throw new Error("No active Chicago deal found.");
  }

  // Mark the row reversed instead of deleting it so the audit trail stays intact.
  resultsSheet.getRange(lastRow, CHICAGO_RESULT_HEADERS.indexOf("Reversed") + 1).setValue(true);
  validateChicagoAndRecompute_();
  clearChicagoInput_(SpreadsheetApp.getActive(), BridgeScoring.suggestNextChicagoDeal(readChicagoDeals_()));
  logAudit_("Undo Last Chicago Score", "Reversed Chicago ledger row " + lastRow + ".");
  return "Reversed the latest active Chicago deal.";
}

function startNewRubber_() {
  var spreadsheet = SpreadsheetApp.getActive();
  var configSheet = spreadsheet.getSheetByName(SHEETS.CONFIG);
  var nextRubberId = createNextRubberId_();

  // Store the new active rubber id in Config and render a clean Rubber scorepad.
  configSheet.getRange("B4").setValue(nextRubberId);
  renderRubberScorepad_(BridgeScoring.createInitialState(nextRubberId));
  clearRubberInput_(spreadsheet);
  logAudit_("Start New Rubber", "Started " + nextRubberId + ".");
  return "Started " + nextRubberId + ".";
}

function validateAndRecomputeAll_() {
  var rubberMessage = validateRubberAndRecompute_();
  var chicagoMessage = validateChicagoAndRecompute_();
  return rubberMessage + " " + chicagoMessage;
}

function validateRubberAndRecompute_() {
  var currentRubberId = getCurrentRubberId_();
  var config = getConfig_();
  var state = BridgeScoring.replayRubberDeals(readRubberDealsForRubber_(currentRubberId), currentRubberId, config);

  // Re-render Rubber derived views from the append-only ledger.
  renderRubberScorepad_(state);
  updateRubbers_(state);
  logAudit_("Validate Rubber", "Recomputed " + currentRubberId + " from Rubber ledger.");
  return "Recomputed Rubber " + currentRubberId + ".";
}

function validateChicagoAndRecompute_() {
  var config = getConfig_();
  renderChicagoScorepad_(BridgeScoring.replayChicagoDeals(readChicagoDeals_(), config));
  logAudit_("Validate Chicago", "Recomputed Chicago scorepad from deal ledger.");
  return "Recomputed Chicago deals.";
}

function getOrCreateSheet_(spreadsheet, name) {
  return spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
}

function getActionCells_(modeKey) {
  return ACTION_CELLS[modeKey] || ACTION_CELLS.RUBBER;
}

function getModeForEntrySheet_(sheetName) {
  if (sheetName === SHEETS.RUBBER_ENTRY) {
    return SCORING_MODES.RUBBER;
  }
  if (sheetName === SHEETS.CHICAGO_ENTRY) {
    return SCORING_MODES.CHICAGO;
  }
  return null;
}

function setupConfigSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.CONFIG);
  var existing = {
    teamAName: "Team A",
    teamBName: "Team B",
    currentRubberId: "R-0001",
    honorMode: "ON",
    fastRubberBonus: 700,
    slowRubberBonus: 500,
    gameThreshold: 100,
  };

  // Preserve existing settings when setup is run as a structure refresh.
  if (!resetData && sheet.getLastRow() >= 8) {
    existing.teamAName = sheet.getRange("B2").getValue() || existing.teamAName;
    existing.teamBName = sheet.getRange("B3").getValue() || existing.teamBName;
    existing.currentRubberId = sheet.getRange("B4").getValue() || existing.currentRubberId;
    existing.honorMode = sheet.getRange("B5").getValue() || existing.honorMode;
    existing.fastRubberBonus = sheet.getRange("B6").getValue() || existing.fastRubberBonus;
    existing.slowRubberBonus = sheet.getRange("B7").getValue() || existing.slowRubberBonus;
    existing.gameThreshold = sheet.getRange("B8").getValue() || existing.gameThreshold;
  }

  sheet.clear();

  // Keep user-editable configuration compact and visible.
  sheet.getRange("A1:B8").setValues([
    ["Setting", "Value"],
    ["Team A Name", existing.teamAName],
    ["Team B Name", existing.teamBName],
    ["Current Rubber ID", existing.currentRubberId],
    ["Honor Mode", existing.honorMode],
    ["Fast Rubber Bonus", existing.fastRubberBonus],
    ["Slow Rubber Bonus", existing.slowRubberBonus],
    ["Game Threshold", existing.gameThreshold],
  ]);
  sheet.getRange("A1:B1").setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("B5").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["ON", "OFF"], true).build());
  sheet.autoResizeColumns(1, 2);
  sheet.setFrozenRows(1);
}

function setupRubberEntrySheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RUBBER_ENTRY);
  var existing = {
    declaringTeam: "",
    level: "",
    strain: "",
    doubleStatus: "",
    tricksTaken: "",
    honorsTeam: "None",
    honorsType: "None",
    notes: "",
    action: "Ready",
    clearConfirmation: "",
    status: "Rubber ready. Use Action to score from desktop or mobile.",
  };

  // Preserve an in-progress Rubber form when setup is used to repair workbook structure.
  if (!resetData && sheet.getLastRow() >= 11) {
    Object.keys(RUBBER_INPUT_CELLS).forEach(function (key) {
      existing[key] = sheet.getRange(RUBBER_INPUT_CELLS[key]).getValue();
    });
    preserveActionCells_(sheet, existing, "RUBBER");
    existing.honorsTeam = existing.honorsTeam || "None";
    existing.honorsType = existing.honorsType || "None";
  }

  sheet.clear();

  // Lay out the fixed Rubber form cells used by submitRubberScore_.
  sheet.getRange("A1:D1").merge().setValue("Bridge Score Genie - Rubber Entry");
  sheet.getRange("A3:B15").setValues([
    ["Field", "Value"],
    ["Declaring Team", existing.declaringTeam],
    ["Contract Level", existing.level],
    ["Strain", existing.strain],
    ["Double Status", existing.doubleStatus],
    ["Tricks Taken", existing.tricksTaken],
    ["Honors Team", existing.honorsTeam],
    ["Honors Type", existing.honorsType],
    ["Notes", existing.notes],
    ["", ""],
    ["Action", existing.action],
    ["Clear Confirmation", existing.clearConfirmation],
    ["Status", existing.status],
  ]);
  sheet.getRange("D3:D10").setValues([
    ["Fill the Rubber fields, then set Action to Submit Score."],
    ["Rubber scoring tracks games, vulnerability, honors, and rubber bonuses."],
    ["Honor Mode defaults to ON in Config."],
    ["Undo Last reverses the latest active Rubber ledger row."],
    ["Start New Rubber preserves history and begins the next rubber."],
    ["Clear Everything requires typing CLEAR EVERYTHING first."],
    ["Status shows success or validation errors after each action."],
    ["Rubber Deals is the source of truth for this mode."],
  ]);
  styleEntrySheet_(sheet, "RUBBER");

  // Add validation lists so players can enter standard Rubber values.
  sheet.getRange(RUBBER_INPUT_CELLS.declaringTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Team A", "Team B"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.level).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 7).build());
  sheet.getRange(RUBBER_INPUT_CELLS.strain).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Clubs", "Diamonds", "Hearts", "Spades", "No Trump"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.doubleStatus).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Undoubled", "Doubled", "Redoubled"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.tricksTaken).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 13).build());
  sheet.getRange(RUBBER_INPUT_CELLS.honorsTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Team A", "Team B"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.honorsType).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Four Trump Honors", "Five Trump Honors", "Four Aces at No Trump"], true).build());
  sheet.getRange(getActionCells_("RUBBER").action).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACTION_VALUES.RUBBER, true).build());
}

function setupChicagoEntrySheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.CHICAGO_ENTRY);
  var existing = {
    setNumber: "",
    dealNumber: "",
    dealer: "",
    declarer: "",
    level: "",
    strain: "",
    doubleStatus: "",
    tricksTaken: "",
    honorsTeam: "None",
    honorsType: "None",
    notes: "",
    action: "Ready",
    clearConfirmation: "",
    status: "Chicago ready. Use Action to score from desktop or mobile.",
  };

  // Preserve an in-progress Chicago form when setup is used to repair workbook structure.
  if (!resetData && sheet.getLastRow() >= 14) {
    Object.keys(CHICAGO_INPUT_CELLS).forEach(function (key) {
      existing[key] = sheet.getRange(CHICAGO_INPUT_CELLS[key]).getValue();
    });
    preserveActionCells_(sheet, existing, "CHICAGO");
    existing.honorsTeam = existing.honorsTeam || "None";
    existing.honorsType = existing.honorsType || "None";
  }

  sheet.clear();

  // Lay out the fixed Chicago form cells used by submitChicagoScore_.
  sheet.getRange("A1:D1").merge().setValue("Bridge Score Genie - Chicago Entry");
  sheet.getRange("A3:B18").setValues([
    ["Field", "Value"],
    ["Set #", existing.setNumber],
    ["Deal #", existing.dealNumber],
    ["Dealer", existing.dealer],
    ["Declarer", existing.declarer],
    ["Contract Level", existing.level],
    ["Strain", existing.strain],
    ["Double Status", existing.doubleStatus],
    ["Tricks Taken", existing.tricksTaken],
    ["Honors Team", existing.honorsTeam],
    ["Honors Type", existing.honorsType],
    ["Notes", existing.notes],
    ["", ""],
    ["Action", existing.action],
    ["Clear Confirmation", existing.clearConfirmation],
    ["Status", existing.status],
  ]);
  sheet.getRange("D3:D12").setValues([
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
  ]);
  styleEntrySheet_(sheet, "CHICAGO");

  // Add validation lists so players can enter standard Chicago values.
  sheet.getRange(CHICAGO_INPUT_CELLS.setNumber).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberGreaterThan(0).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.dealNumber).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 4).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.dealer).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["N", "E", "S", "W"], true).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.declarer).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["N", "E", "S", "W"], true).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.level).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 7).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.strain).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Clubs", "Diamonds", "Hearts", "Spades", "No Trump"], true).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.doubleStatus).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Undoubled", "Doubled", "Redoubled"], true).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.tricksTaken).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 13).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.honorsTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "NS", "EW"], true).build());
  sheet.getRange(CHICAGO_INPUT_CELLS.honorsType).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Four Trump Honors", "Five Trump Honors", "Four Aces at No Trump"], true).build());
  sheet.getRange(getActionCells_("CHICAGO").action).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACTION_VALUES.CHICAGO, true).build());
}

function preserveActionCells_(sheet, existing, modeKey) {
  var actionCells = getActionCells_(modeKey);
  if (sheet.getLastRow() >= Number(actionCells.status.replace("B", ""))) {
    existing.action = sheet.getRange(actionCells.action).getValue() || "Ready";
    existing.clearConfirmation = sheet.getRange(actionCells.clearConfirmation).getValue() || "";
    existing.status = sheet.getRange(actionCells.status).getValue() || existing.status;
  }
}

function styleEntrySheet_(sheet, modeKey) {
  var actionCells = getActionCells_(modeKey);

  // Keep entry sheets visually consistent across Rubber and Chicago modes.
  sheet.getRange("A1:D1").setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A3:B3").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange(actionCells.block).setBackground("#F6F8FA");
  sheet.getRange(actionCells.status).setWrap(true);
  sheet.getRange("D3:D12").setWrap(true).setBackground("#F6F8FA");
  sheet.setColumnWidths(1, 1, 160);
  sheet.setColumnWidths(2, 1, 260);
  sheet.setColumnWidths(4, 1, 390);
  sheet.setRowHeight(Number(actionCells.status.replace("B", "")), 56);
  sheet.setFrozenRows(3);
}

function setupRubberDealsSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RUBBER_DEALS);
  if (resetData) {
    sheet.clear();
  }

  // The Rubber ledger is append-only and should remain easy to audit.
  sheet.getRange(1, 1, 1, RUBBER_DEAL_HEADERS.length).setValues([RUBBER_DEAL_HEADERS]);
  sheet.getRange(1, 1, 1, RUBBER_DEAL_HEADERS.length).setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, RUBBER_DEAL_HEADERS.length);
}

function setupChicagoResultsSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.CHICAGO_RESULTS);
  if (resetData) {
    sheet.clear();
  }

  // The Chicago ledger stores scored deals and carryover state for each four-deal set.
  sheet.getRange(1, 1, 1, CHICAGO_RESULT_HEADERS.length).setValues([CHICAGO_RESULT_HEADERS]);
  sheet.getRange(1, 1, 1, CHICAGO_RESULT_HEADERS.length).setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, CHICAGO_RESULT_HEADERS.length);
}

function setupRubbersSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RUBBERS);
  if (resetData) {
    sheet.clear();
  }
  sheet.getRange("A1:H1").setValues([["Rubber ID", "Status", "Winner", "Games Team A", "Games Team B", "Total Team A", "Total Team B", "Updated At"]]);
  sheet.getRange("A1:H1").setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 8);
}

function setupRulesSheet_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RULES);
  sheet.clear();

  // Store a compact in-workbook reference so users can audit both scoring modes.
  sheet.getRange("A1:C18").setValues([
    ["Bridge Score Genie Scoring Reference", "", ""],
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
  ]);
  sheet.getRange("A1:C1").merge().setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A2:C2").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.setColumnWidths(1, 1, 170);
  sheet.setColumnWidths(2, 1, 360);
  sheet.setColumnWidths(3, 1, 430);
  sheet.getRange("A1:C18").setWrap(true);
}

function setupAuditSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.AUDIT);
  if (resetData) {
    sheet.clear();
  }
  sheet.getRange("A1:C1").setValues([["Timestamp", "Action", "Details"]]);
  sheet.getRange("A1:C1").setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, 1, 180);
  sheet.setColumnWidths(2, 1, 180);
  sheet.setColumnWidths(3, 1, 560);
}

function readRubberInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RUBBER_ENTRY);

  // Map fixed Rubber input cells into the scoring engine's generic input structure.
  return {
    declaringTeam: sheet.getRange(RUBBER_INPUT_CELLS.declaringTeam).getValue(),
    level: sheet.getRange(RUBBER_INPUT_CELLS.level).getValue(),
    strain: sheet.getRange(RUBBER_INPUT_CELLS.strain).getValue(),
    doubleStatus: sheet.getRange(RUBBER_INPUT_CELLS.doubleStatus).getValue(),
    tricksTaken: sheet.getRange(RUBBER_INPUT_CELLS.tricksTaken).getValue(),
    honorsTeam: sheet.getRange(RUBBER_INPUT_CELLS.honorsTeam).getValue() || "None",
    honorsType: sheet.getRange(RUBBER_INPUT_CELLS.honorsType).getValue() || "None",
    notes: sheet.getRange(RUBBER_INPUT_CELLS.notes).getValue(),
  };
}

function readChicagoInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.CHICAGO_ENTRY);

  // Map fixed Chicago input cells into the stateful Chicago scoring function.
  return {
    setNumber: sheet.getRange(CHICAGO_INPUT_CELLS.setNumber).getValue(),
    dealNumber: sheet.getRange(CHICAGO_INPUT_CELLS.dealNumber).getValue(),
    dealer: sheet.getRange(CHICAGO_INPUT_CELLS.dealer).getValue(),
    declarer: sheet.getRange(CHICAGO_INPUT_CELLS.declarer).getValue(),
    level: sheet.getRange(CHICAGO_INPUT_CELLS.level).getValue(),
    strain: sheet.getRange(CHICAGO_INPUT_CELLS.strain).getValue(),
    doubleStatus: sheet.getRange(CHICAGO_INPUT_CELLS.doubleStatus).getValue(),
    tricksTaken: sheet.getRange(CHICAGO_INPUT_CELLS.tricksTaken).getValue(),
    honorsTeam: sheet.getRange(CHICAGO_INPUT_CELLS.honorsTeam).getValue() || "None",
    honorsType: sheet.getRange(CHICAGO_INPUT_CELLS.honorsType).getValue() || "None",
    notes: sheet.getRange(CHICAGO_INPUT_CELLS.notes).getValue(),
  };
}

function resolveChicagoInputDefaults_(input, activeDeals) {
  var suggestion = BridgeScoring.suggestNextChicagoDeal(activeDeals);
  var resolved = {
    setNumber: input.setNumber,
    dealNumber: input.dealNumber,
    dealer: input.dealer,
    declarer: input.declarer,
    level: input.level,
    strain: input.strain,
    doubleStatus: input.doubleStatus,
    tricksTaken: input.tricksTaken,
    honorsTeam: input.honorsTeam,
    honorsType: input.honorsType,
    notes: input.notes,
  };

  // If users leave sequence fields blank, infer them from the latest active Chicago row.
  if (resolved.setNumber === "") {
    resolved.setNumber = suggestion.setNumber;
  }
  if (resolved.dealNumber === "") {
    resolved.dealNumber = suggestion.dealNumber;
  }
  if (String(resolved.dealer || "").trim() === "") {
    resolved.dealer = suggestion.dealer;
  }
  return resolved;
}

function assertUniqueChicagoDeal_(activeDeals, input) {
  var setNumber = Number(input.setNumber);
  var dealNumber = Number(input.dealNumber);
  var alreadyExists = activeDeals.some(function (deal) {
    return !isReversedLedgerValue_(deal.reversed)
      && Number(deal.setNumber) === setNumber
      && Number(deal.dealNumber) === dealNumber;
  });
  if (alreadyExists) {
    throw new Error("Chicago set " + setNumber + ", deal " + dealNumber + " already exists. Undo it first or choose another deal.");
  }
}

function clearRubberInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.RUBBER_ENTRY);

  // Preserve dropdown defaults while clearing Rubber fields that vary by hand.
  sheet.getRangeList([
    RUBBER_INPUT_CELLS.declaringTeam,
    RUBBER_INPUT_CELLS.level,
    RUBBER_INPUT_CELLS.strain,
    RUBBER_INPUT_CELLS.doubleStatus,
    RUBBER_INPUT_CELLS.tricksTaken,
    RUBBER_INPUT_CELLS.notes,
  ]).clearContent();
  sheet.getRange(RUBBER_INPUT_CELLS.honorsTeam).setValue("None");
  sheet.getRange(RUBBER_INPUT_CELLS.honorsType).setValue("None");
}

function clearChicagoInput_(spreadsheet, suggestion) {
  var sheet = spreadsheet.getSheetByName(SHEETS.CHICAGO_ENTRY);
  var next = suggestion || {};

  // Preserve editable sequence suggestions while clearing fields that vary by deal.
  sheet.getRange(CHICAGO_INPUT_CELLS.setNumber).setValue(next.setNumber || "");
  sheet.getRange(CHICAGO_INPUT_CELLS.dealNumber).setValue(next.dealNumber || "");
  sheet.getRange(CHICAGO_INPUT_CELLS.dealer).setValue(next.dealer || "");
  sheet.getRangeList([
    CHICAGO_INPUT_CELLS.declarer,
    CHICAGO_INPUT_CELLS.level,
    CHICAGO_INPUT_CELLS.strain,
    CHICAGO_INPUT_CELLS.doubleStatus,
    CHICAGO_INPUT_CELLS.tricksTaken,
    CHICAGO_INPUT_CELLS.notes,
  ]).clearContent();
  sheet.getRange(CHICAGO_INPUT_CELLS.honorsTeam).setValue("None");
  sheet.getRange(CHICAGO_INPUT_CELLS.honorsType).setValue("None");
}

function resetActionCell_(modeKey) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SCORING_MODES[modeKey].entrySheet);
  if (!sheet) {
    return;
  }
  sheet.getRange(getActionCells_(modeKey).action).setValue("Ready");
}

function setActionStatus_(modeKey, message) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SCORING_MODES[modeKey].entrySheet);
  if (!sheet) {
    return;
  }

  // Put trigger and menu feedback in a cell so Android users see the result.
  sheet.getRange(getActionCells_(modeKey).status).setValue(new Date().toLocaleString() + " - " + message);
}

function isReversedLedgerValue_(value) {
  // Treat Sheets booleans and typed text consistently when identifying reversed rows.
  return value === true || String(value).trim().toUpperCase() === "TRUE";
}

function getConfig_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CONFIG);

  // Convert sheet configuration into engine options.
  return {
    teamAName: sheet.getRange("B2").getValue() || "Team A",
    teamBName: sheet.getRange("B3").getValue() || "Team B",
    honorsEnabled: String(sheet.getRange("B5").getValue()).toUpperCase() !== "OFF",
  };
}

function getCurrentRubberId_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CONFIG);
  if (!sheet) {
    return "R-0001";
  }
  return sheet.getRange("B4").getValue() || "R-0001";
}

function createNextRubberId_() {
  var dealsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBER_DEALS);
  var maxRubber = 0;
  var values = dealsSheet.getDataRange().getValues();

  // Inspect existing ledger IDs so the next rubber number is stable after recompute.
  values.slice(1).forEach(function (row) {
    var rubberId = String(row[1] || "");
    var match = rubberId.match(/^R-(\d+)$/);
    if (match) {
      maxRubber = Math.max(maxRubber, Number(match[1]));
    }
  });

  var next = Math.max(maxRubber + 1, Number(String(getCurrentRubberId_()).replace("R-", "")) + 1 || 1);
  return "R-" + String(next).padStart(4, "0");
}

function appendRubberDealRow_(dealScore) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBER_DEALS);

  // Keep the row order aligned with RUBBER_DEAL_HEADERS for reliable replay.
  sheet.appendRow([
    new Date(),
    dealScore.rubberId,
    dealScore.dealNumber,
    dealScore.declaringTeam,
    dealScore.level,
    dealScore.strain,
    dealScore.doubleStatus,
    dealScore.tricksTaken,
    dealScore.requiredTricks,
    dealScore.made,
    dealScore.vulnerable,
    dealScore.scoreSide,
    dealScore.belowLine,
    dealScore.overtricks,
    dealScore.penalty,
    dealScore.insult,
    dealScore.slam,
    dealScore.honorsTeam,
    dealScore.honorsType,
    dealScore.honors,
    dealScore.rubberBonus,
    dealScore.gameCompleted,
    dealScore.rubberCompleted,
    dealScore.totalForTeamA,
    dealScore.totalForTeamB,
    dealScore.notes,
    false,
  ]);
}

function appendChicagoDealRow_(result) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CHICAGO_RESULTS);

  // Keep the row order aligned with CHICAGO_RESULT_HEADERS for reliable summaries.
  sheet.appendRow([
    new Date(),
    result.setNumber,
    result.dealNumber,
    result.dealer,
    result.declarer,
    result.declaringSide,
    result.vulnerability,
    result.level,
    result.strain,
    result.doubleStatus,
    result.tricksTaken,
    result.requiredTricks,
    result.made,
    result.scoreForNS,
    result.scoreForEW,
    result.contractPoints,
    result.overtricks,
    result.penalty,
    result.insult,
    result.gameBonus,
    result.partscoreBonus,
    result.slam,
    result.honorsTeam,
    result.honorsType,
    result.honors,
    result.gameCompleted,
    result.setCompleted,
    result.winner,
    result.currentPartscoreNS,
    result.currentPartscoreEW,
    result.totalNS,
    result.totalEW,
    result.notes,
    false,
  ]);
}

function readRubberDealsForRubber_(rubberId) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBER_DEALS);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return [];
  }

  // Convert Rubber ledger rows back into scoreable input objects for replay.
  return values.slice(1)
    .filter(function (row) {
      return row[1] === rubberId;
    })
    .map(function (row) {
      return {
        rubberId: row[1],
        dealNumber: row[2],
        declaringTeam: row[3],
        level: row[4],
        strain: row[5],
        doubleStatus: row[6],
        tricksTaken: row[7],
        honorsTeam: row[17] || "None",
        honorsType: row[18] || "None",
        notes: row[25] || "",
        reversed: row[26],
      };
    });
}

function readChicagoDeals_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CHICAGO_RESULTS);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return [];
  }

  // Convert Chicago ledger rows back into scoreable input objects for replay.
  return values.slice(1)
    .filter(function (row) {
      return row[1] !== "";
    })
    .map(function (row) {
      return {
        setNumber: row[1],
        dealNumber: row[2],
        dealer: row[3],
        declarer: row[4],
        level: row[7],
        strain: row[8],
        doubleStatus: row[9],
        tricksTaken: row[10],
        honorsTeam: row[22] || "None",
        honorsType: row[23] || "None",
        notes: row[32] || "",
        reversed: row[33],
      };
    });
}

function findLastActiveRubberDealRow_(sheet, rubberId) {
  var lastRow = sheet.getLastRow();

  // Walk backward so undo always targets the latest active Rubber deal.
  for (var row = lastRow; row >= 2; row -= 1) {
    var rowRubberId = sheet.getRange(row, 2).getValue();
    var reversed = sheet.getRange(row, RUBBER_DEAL_HEADERS.indexOf("Reversed") + 1).getValue();
    if (rowRubberId === rubberId && !isReversedLedgerValue_(reversed)) {
      return row;
    }
  }
  return null;
}

function findLastActiveChicagoResultRow_(sheet) {
  var lastRow = sheet.getLastRow();

  // Walk backward so undo always targets the latest active Chicago deal.
  for (var row = lastRow; row >= 2; row -= 1) {
    var setNumber = sheet.getRange(row, 2).getValue();
    var reversed = sheet.getRange(row, CHICAGO_RESULT_HEADERS.indexOf("Reversed") + 1).getValue();
    if (setNumber !== "" && !isReversedLedgerValue_(reversed)) {
      return row;
    }
  }
  return null;
}

function renderRubberScorepad_(state) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBER_SCOREPAD);
  var summary = BridgeScoring.summarizeState(state);
  sheet.clear();

  // Render a compact current-rubber scorepad from derived state.
  sheet.getRange("A1:E1").merge().setValue("Bridge Score Genie - Rubber Scorepad");
  sheet.getRange("A3:E8").setValues([
    ["Rubber ID", summary.rubberId, "", "Status", summary.completed ? "Complete" : "In Progress"],
    ["Winner", summary.winner || "-", "", "Next Deal #", summary.nextDealNumber],
    ["", "Team A", "Team B", "", ""],
    ["Games Won", summary.gamesWonTeamA, summary.gamesWonTeamB, "", ""],
    ["Current Below Line", summary.currentBelowTeamA, summary.currentBelowTeamB, "", ""],
    ["Total Score", summary.totalTeamA, summary.totalTeamB, "", ""],
  ]);
  sheet.getRange("A10:C14").setValues([
    ["Score Type", "Team A", "Team B"],
    ["Above Line", summary.aboveTeamA, summary.aboveTeamB],
    ["Below Line Total", summary.totalBelowTeamA, summary.totalBelowTeamB],
    ["Current Below Line", summary.currentBelowTeamA, summary.currentBelowTeamB],
    ["Grand Total", summary.totalTeamA, summary.totalTeamB],
  ]);

  var recentDeals = state.deals.slice(-8).map(function (deal) {
    return [
      deal.dealNumber,
      deal.declaringTeam,
      deal.level + " " + deal.strain + " " + deal.doubleStatus,
      deal.tricksTaken,
      deal.scoreSide,
      deal.belowLine + deal.overtricks + deal.penalty + deal.insult + deal.slam + deal.honors + deal.rubberBonus,
    ];
  });
  sheet.getRange("A17:F17").setValues([["Deal #", "Declarer", "Contract", "Tricks", "Score Side", "Deal Points"]]);
  if (recentDeals.length > 0) {
    sheet.getRange(18, 1, recentDeals.length, 6).setValues(recentDeals);
  }

  renderDealBreakdown_(sheet, 28, state.deals.length > 0 ? state.deals[state.deals.length - 1] : null);
  styleScorepad_(sheet, "A1:E1", ["A5:C5", "A10:C10", "A17:F17"]);
  sheet.getRange("B11:C14").setNumberFormat("#,##0");
  sheet.setColumnWidth(5, 420);
}

function renderChicagoScorepad_(state) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.CHICAGO_SCOREPAD);
  var summary = BridgeScoring.summarizeChicagoState(state);
  sheet.clear();

  // Render Chicago set totals and carryover part-scores from replayed state.
  sheet.getRange("A1:H1").merge().setValue("Bridge Score Genie - Chicago Scorepad");
  sheet.getRange("A3:H7").setValues([
    ["Deals Scored", summary.resultCount, "", "Sets", summary.setCount, "", "Completed Sets", summary.completedSetCount],
    ["Overall NS", summary.totalNS, "", "Overall EW", summary.totalEW, "", "Leader", summary.totalNS > summary.totalEW ? "NS" : summary.totalEW > summary.totalNS ? "EW" : "-"],
    ["Current Set", summary.currentSetNumber || 1, "", "Status", summary.currentSetCompleted ? "Complete" : "In Progress", "", "Winner", summary.currentSetWinner || "-"],
    ["Set Partscore NS", summary.currentSetPartscoreNS, "", "Set Partscore EW", summary.currentSetPartscoreEW, "", "", ""],
    ["Set Total NS", summary.currentSetTotalNS, "", "Set Total EW", summary.currentSetTotalEW, "", "", ""],
  ]);
  sheet.getRange("A10:I10").setValues([["Set", "Deal", "Dealer", "Declarer", "Contract", "Vulnerability", "Tricks", "NS Score", "EW Score"]]);

  var recentDeals = summary.recentDeals.map(function (deal) {
    return [
      deal.setNumber,
      deal.dealNumber,
      deal.dealer,
      deal.declarer,
      deal.level + " " + deal.strain + " " + deal.doubleStatus,
      deal.vulnerability,
      deal.tricksTaken,
      deal.scoreForNS,
      deal.scoreForEW,
    ];
  });
  if (recentDeals.length > 0) {
    sheet.getRange(11, 1, recentDeals.length, 9).setValues(recentDeals);
  }

  renderDealBreakdown_(sheet, 21, state.deals.length > 0 ? state.deals[state.deals.length - 1] : null);

  sheet.getRange("A37:G37").setValues([["Set", "Deals", "Status", "Winner", "NS Total", "EW Total", "Partscore Carryover"]]);
  var setRows = summary.setSummaries.map(function (setSummary) {
    return [
      setSummary.setNumber,
      setSummary.dealCount,
      setSummary.completed ? "Complete" : "In Progress",
      setSummary.winner || "-",
      setSummary.totalNS,
      setSummary.totalEW,
      "NS " + setSummary.partscoreNS + " / EW " + setSummary.partscoreEW,
    ];
  });
  if (setRows.length > 0) {
    sheet.getRange(38, 1, setRows.length, 7).setValues(setRows);
  }

  styleScorepad_(sheet, "A1:H1", ["A10:I10", "A37:G37"]);
  sheet.getRange("B3:H7").setNumberFormat("#,##0");
  sheet.getRange("H11:I40").setNumberFormat("#,##0");
  sheet.getRange("E38:F120").setNumberFormat("#,##0");
  sheet.setColumnWidth(5, 420);
}

function renderDealBreakdown_(sheet, startRow, deal) {
  var rows = deal && deal.breakdownRows ? deal.breakdownRows : [];
  var values = rows.length > 0
    ? rows.map(function (row) {
      return [
        row.component,
        row.calculation,
        row.points,
        row.scoredTo,
        row.note,
      ];
    })
    : [["No scored deal yet", "", 0, "-", "Submit a score to see the current deal breakdown."]];

  // Render the latest deal explanation as a sheet-native table with per-component notes.
  sheet.getRange(startRow, 1, 1, 5).merge().setValue("Current Deal Breakdown");
  sheet.getRange(startRow + 1, 1, 1, 5).setValues([["Component", "Calculation", "Points", "Scored To", "Note"]]);
  sheet.getRange(startRow + 2, 1, values.length, 5).setValues(values);
  sheet.getRange(startRow, 1, 1, 5).setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange(startRow + 1, 1, 1, 5).setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange(startRow + 2, 1, values.length, 5).setWrap(true).setVerticalAlignment("top");
  sheet.getRange(startRow + 2, 3, values.length, 1).setNumberFormat("#,##0");
  sheet.setRowHeights(startRow + 2, values.length, 52);
}

function styleScorepad_(sheet, titleRange, headerRanges) {
  // Apply shared scorepad styling for consistent Rubber and Chicago views.
  sheet.getRange(titleRange).setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  headerRanges.forEach(function (range) {
    sheet.getRange(range).setFontWeight("bold").setBackground("#D9EAF7");
  });
  sheet.setColumnWidths(1, 9, 140);
  sheet.setFrozenRows(1);
}

function updateRubbers_(state) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.RUBBERS);
  var summary = BridgeScoring.summarizeState(state);
  var values = sheet.getDataRange().getValues();
  var targetRow = null;

  // Upsert one summary row per rubber.
  for (var row = 2; row <= values.length; row += 1) {
    if (values[row - 1][0] === summary.rubberId) {
      targetRow = row;
      break;
    }
  }
  if (!targetRow) {
    targetRow = sheet.getLastRow() + 1;
  }

  sheet.getRange(targetRow, 1, 1, 8).setValues([[
    summary.rubberId,
    summary.completed ? "Complete" : "In Progress",
    summary.winner || "",
    summary.gamesWonTeamA,
    summary.gamesWonTeamB,
    summary.totalTeamA,
    summary.totalTeamB,
    new Date(),
  ]]);
}

function logAudit_(action, details) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.AUDIT);
  if (!sheet) {
    return;
  }

  // Record user-visible operational history for support and troubleshooting.
  sheet.appendRow([new Date(), action, details]);
}
