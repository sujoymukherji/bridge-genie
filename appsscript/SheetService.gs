var SHEETS = {
  RUBBER_ENTRY: "Rubber Entry",
  DUPLICATE_ENTRY: "Duplicate Entry",
  RUBBER_SCOREPAD: "Rubber Scorepad",
  DUPLICATE_SCOREPAD: "Duplicate Scorepad",
  RUBBER_DEALS: "Rubber Deals",
  DUPLICATE_RESULTS: "Duplicate Results",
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

var DUPLICATE_INPUT_CELLS = {
  boardNumber: "B4",
  declarer: "B5",
  vulnerability: "B6",
  level: "B7",
  strain: "B8",
  doubleStatus: "B9",
  tricksTaken: "B10",
  notes: "B11",
};

var ACTION_CELLS = {
  action: "B13",
  clearConfirmation: "B14",
  status: "B15",
};

var ACTION_VALUES = {
  RUBBER: ["Ready", "Submit Score", "Undo Last", "Start New Rubber", "Validate / Recompute", "Clear Everything"],
  DUPLICATE: ["Ready", "Submit Score", "Undo Last", "Validate / Recompute", "Clear Everything"],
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

var DUPLICATE_RESULT_HEADERS = [
  "Timestamp",
  "Board #",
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
  "Raw Score Declarer",
  "Contract Points",
  "Overtricks",
  "Penalty",
  "Insult",
  "Game/Partscore Bonus",
  "Slam",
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
  DUPLICATE: {
    key: "DUPLICATE",
    label: "Duplicate",
    entrySheet: SHEETS.DUPLICATE_ENTRY,
    scorepadSheet: SHEETS.DUPLICATE_SCOREPAD,
    ledgerSheet: SHEETS.DUPLICATE_RESULTS,
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Bridge Score Genie")
    .addItem("Submit Rubber Score", "submitRubberScoreFromSheet")
    .addItem("Submit Duplicate Score", "submitDuplicateScoreFromSheet")
    .addSeparator()
    .addItem("Undo Last Rubber Score", "undoLastRubberScore")
    .addItem("Undo Last Duplicate Score", "undoLastDuplicateScore")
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
  setActionStatus_("DUPLICATE", "Workbook ready. Use Action to score Duplicate from desktop or mobile.");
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
  setActionStatus_("DUPLICATE", "Edit trigger installed. Use the Action cell on desktop or mobile.");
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
  if (!mode || range.getA1Notation() !== ACTION_CELLS.action) {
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

function submitDuplicateScoreFromSheet() {
  runMenuAction_("DUPLICATE", "Submit Duplicate Score", submitDuplicateScore_);
}

function undoLastRubberScore() {
  runMenuAction_("RUBBER", "Undo Last Rubber Score", undoLastRubberScore_);
}

function undoLastDuplicateScore() {
  runMenuAction_("DUPLICATE", "Undo Last Duplicate Score", undoLastDuplicateScore_);
}

function startNewRubber() {
  runMenuAction_("RUBBER", "Start New Rubber", startNewRubber_);
}

function validateAndRecompute() {
  try {
    var message = executeLockedAction_(validateAndRecomputeAll_);
    setActionStatus_("RUBBER", message);
    setActionStatus_("DUPLICATE", message);
  } catch (error) {
    setActionStatus_("RUBBER", "Validate / Recompute failed: " + error.message);
    setActionStatus_("DUPLICATE", "Validate / Recompute failed: " + error.message);
    SpreadsheetApp.getUi().alert("Validate / Recompute failed: " + error.message);
    throw error;
  }
}

function clearEverythingWithConfirmation() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.alert(
    "Clear Everything",
    "This will clear all Rubber and Duplicate scores, summaries, and audit entries. Continue?",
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
  setActionStatus_("DUPLICATE", "Workbook data cleared.");
}

function initializeWorkbook_(resetData) {
  var spreadsheet = SpreadsheetApp.getActive();

  // Create all sheets before formatting so cross-sheet actions have stable targets.
  Object.keys(SHEETS).forEach(function (key) {
    getOrCreateSheet_(spreadsheet, SHEETS[key]);
  });

  setupConfigSheet_(spreadsheet, resetData);
  setupRubberEntrySheet_(spreadsheet, resetData);
  setupDuplicateEntrySheet_(spreadsheet, resetData);
  setupRubberDealsSheet_(spreadsheet, resetData);
  setupDuplicateResultsSheet_(spreadsheet, resetData);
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
    return modeKey === "RUBBER" ? submitRubberScore_() : submitDuplicateScore_();
  }
  if (normalizedAction === "undo") {
    return modeKey === "RUBBER" ? undoLastRubberScore_() : undoLastDuplicateScore_();
  }
  if (normalizedAction === "startNewRubber" && modeKey === "RUBBER") {
    return startNewRubber_();
  }
  if (normalizedAction === "validate") {
    return modeKey === "RUBBER" ? validateRubberAndRecompute_() : validateDuplicateAndRecompute_();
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
  var confirmation = String(sheet.getRange(ACTION_CELLS.clearConfirmation).getValue() || "").trim();
  if (confirmation !== CLEAR_CONFIRMATION_TEXT) {
    throw new Error("Type " + CLEAR_CONFIRMATION_TEXT + " in " + ACTION_CELLS.clearConfirmation + " before clearing everything.");
  }
  sheet.getRange(ACTION_CELLS.clearConfirmation).clearContent();
  return clearEverything_();
}

function clearEverything_() {
  // Clear owned data sheets and return both scoring modes to their initial state.
  initializeWorkbook_(true);
  renderRubberScorepad_(BridgeScoring.createInitialState("R-0001"));
  renderDuplicateScorepad_([]);
  setActionStatus_("RUBBER", "Workbook data cleared.");
  setActionStatus_("DUPLICATE", "Workbook data cleared.");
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

function submitDuplicateScore_() {
  var spreadsheet = SpreadsheetApp.getActive();

  // Duplicate contract scoring is stateless, so each submitted result stands alone.
  var result = BridgeScoring.scoreDuplicateDeal(readDuplicateInput_(spreadsheet));
  appendDuplicateResultRow_(result);
  renderDuplicateScorepad_(readDuplicateResults_());
  clearDuplicateInput_(spreadsheet);
  logAudit_("Submit Duplicate Score", "Board " + result.boardNumber + " scored " + result.scoreForNS + " for NS.");
  return "Duplicate board " + result.boardNumber + " scored. NS " + result.scoreForNS + ", EW " + result.scoreForEW + ".";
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

function undoLastDuplicateScore_() {
  var resultsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DUPLICATE_RESULTS);
  var lastRow = findLastActiveDuplicateResultRow_(resultsSheet);
  if (!lastRow) {
    throw new Error("No active Duplicate result found.");
  }

  // Mark the row reversed instead of deleting it so the audit trail stays intact.
  resultsSheet.getRange(lastRow, DUPLICATE_RESULT_HEADERS.indexOf("Reversed") + 1).setValue(true);
  validateDuplicateAndRecompute_();
  logAudit_("Undo Last Duplicate Score", "Reversed Duplicate result row " + lastRow + ".");
  return "Reversed the latest active Duplicate result.";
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
  var duplicateMessage = validateDuplicateAndRecompute_();
  return rubberMessage + " " + duplicateMessage;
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

function validateDuplicateAndRecompute_() {
  renderDuplicateScorepad_(readDuplicateResults_());
  logAudit_("Validate Duplicate", "Recomputed Duplicate scorepad from result ledger.");
  return "Recomputed Duplicate results.";
}

function getOrCreateSheet_(spreadsheet, name) {
  return spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
}

function getModeForEntrySheet_(sheetName) {
  if (sheetName === SHEETS.RUBBER_ENTRY) {
    return SCORING_MODES.RUBBER;
  }
  if (sheetName === SHEETS.DUPLICATE_ENTRY) {
    return SCORING_MODES.DUPLICATE;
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
    preserveActionCells_(sheet, existing);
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
  styleEntrySheet_(sheet);

  // Add validation lists so players can enter standard Rubber values.
  sheet.getRange(RUBBER_INPUT_CELLS.declaringTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Team A", "Team B"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.level).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 7).build());
  sheet.getRange(RUBBER_INPUT_CELLS.strain).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Clubs", "Diamonds", "Hearts", "Spades", "No Trump"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.doubleStatus).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Undoubled", "Doubled", "Redoubled"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.tricksTaken).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 13).build());
  sheet.getRange(RUBBER_INPUT_CELLS.honorsTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Team A", "Team B"], true).build());
  sheet.getRange(RUBBER_INPUT_CELLS.honorsType).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Four Trump Honors", "Five Trump Honors", "Four Aces at No Trump"], true).build());
  sheet.getRange(ACTION_CELLS.action).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACTION_VALUES.RUBBER, true).build());
}

function setupDuplicateEntrySheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.DUPLICATE_ENTRY);
  var existing = {
    boardNumber: "",
    declarer: "",
    vulnerability: "Auto",
    level: "",
    strain: "",
    doubleStatus: "",
    tricksTaken: "",
    notes: "",
    action: "Ready",
    clearConfirmation: "",
    status: "Duplicate ready. Use Action to score from desktop or mobile.",
  };

  // Preserve an in-progress Duplicate form when setup is used to repair workbook structure.
  if (!resetData && sheet.getLastRow() >= 11) {
    Object.keys(DUPLICATE_INPUT_CELLS).forEach(function (key) {
      existing[key] = sheet.getRange(DUPLICATE_INPUT_CELLS[key]).getValue();
    });
    preserveActionCells_(sheet, existing);
    existing.vulnerability = existing.vulnerability || "Auto";
  }

  sheet.clear();

  // Lay out the fixed Duplicate form cells used by submitDuplicateScore_.
  sheet.getRange("A1:D1").merge().setValue("Bridge Score Genie - Duplicate Entry");
  sheet.getRange("A3:B15").setValues([
    ["Field", "Value"],
    ["Board #", existing.boardNumber],
    ["Declarer", existing.declarer],
    ["Vulnerability", existing.vulnerability],
    ["Contract Level", existing.level],
    ["Strain", existing.strain],
    ["Double Status", existing.doubleStatus],
    ["Tricks Taken", existing.tricksTaken],
    ["Notes", existing.notes],
    ["", ""],
    ["Action", existing.action],
    ["Clear Confirmation", existing.clearConfirmation],
    ["Status", existing.status],
  ]);
  sheet.getRange("D3:D10").setValues([
    ["Fill the Duplicate fields, then set Action to Submit Score."],
    ["Duplicate scoring is a one-board contract score, not matchpoints or IMPs."],
    ["Vulnerability can be Auto from Board # or manually selected."],
    ["No honors, below-line games, or rubber bonuses apply in Duplicate."],
    ["Undo Last reverses the latest active Duplicate result row."],
    ["Clear Everything requires typing CLEAR EVERYTHING first."],
    ["Status shows success or validation errors after each action."],
    ["Duplicate Results is the source of truth for this mode."],
  ]);
  styleEntrySheet_(sheet);

  // Add validation lists so players can enter standard Duplicate values.
  sheet.getRange(DUPLICATE_INPUT_CELLS.boardNumber).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberGreaterThan(0).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.declarer).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["N", "E", "S", "W"], true).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.vulnerability).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Auto", "None", "NS", "EW", "Both"], true).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.level).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 7).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.strain).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Clubs", "Diamonds", "Hearts", "Spades", "No Trump"], true).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.doubleStatus).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Undoubled", "Doubled", "Redoubled"], true).build());
  sheet.getRange(DUPLICATE_INPUT_CELLS.tricksTaken).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 13).build());
  sheet.getRange(ACTION_CELLS.action).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACTION_VALUES.DUPLICATE, true).build());
}

function preserveActionCells_(sheet, existing) {
  if (sheet.getLastRow() >= 15) {
    existing.action = sheet.getRange(ACTION_CELLS.action).getValue() || "Ready";
    existing.clearConfirmation = sheet.getRange(ACTION_CELLS.clearConfirmation).getValue() || "";
    existing.status = sheet.getRange(ACTION_CELLS.status).getValue() || existing.status;
  }
}

function styleEntrySheet_(sheet) {
  // Keep entry sheets visually consistent across Rubber and Duplicate modes.
  sheet.getRange("A1:D1").setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A3:B3").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange("A13:B15").setBackground("#F6F8FA");
  sheet.getRange("B15").setWrap(true);
  sheet.getRange("D3:D10").setWrap(true).setBackground("#F6F8FA");
  sheet.setColumnWidths(1, 1, 160);
  sheet.setColumnWidths(2, 1, 260);
  sheet.setColumnWidths(4, 1, 390);
  sheet.setRowHeight(15, 56);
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

function setupDuplicateResultsSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.DUPLICATE_RESULTS);
  if (resetData) {
    sheet.clear();
  }

  // The Duplicate ledger stores raw contract scores; comparison scoring can be layered later.
  sheet.getRange(1, 1, 1, DUPLICATE_RESULT_HEADERS.length).setValues([DUPLICATE_RESULT_HEADERS]);
  sheet.getRange(1, 1, 1, DUPLICATE_RESULT_HEADERS.length).setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, DUPLICATE_RESULT_HEADERS.length);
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
    ["Duplicate", "Each board is scored independently", "No accumulated games, honors, or rubber bonuses"],
    ["Duplicate", "Partscore bonus is 50", "When made contract points are below 100"],
    ["Duplicate", "Game bonus is 300 not vulnerable, 500 vulnerable", "When made contract points are 100+"],
    ["Duplicate", "Board vulnerability can be Auto", "Auto uses the standard 16-board vulnerability cycle"],
    ["Minors", "20 per odd trick", "Clubs and Diamonds"],
    ["Majors", "30 per odd trick", "Hearts and Spades"],
    ["No Trump", "40 first odd trick, 30 later", "Undoubled overtricks score 30"],
    ["Doubled made", "Contract points x2", "Insult bonus 50"],
    ["Redoubled made", "Contract points x4", "Insult bonus 100"],
    ["Small slam", "500 not vulnerable, 750 vulnerable", "Bid and made"],
    ["Grand slam", "1000 not vulnerable, 1500 vulnerable", "Bid and made"],
    ["Source", "https://en.wikipedia.org/wiki/Bridge_scoring", "Scoring reference"],
    ["Source", "https://en.wikipedia.org/wiki/Duplicate_bridge", "Duplicate format reference"],
  ]);
  sheet.getRange("A1:C1").merge().setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A2:C2").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.setColumnWidths(1, 1, 170);
  sheet.setColumnWidths(2, 1, 360);
  sheet.setColumnWidths(3, 1, 360);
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

function readDuplicateInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.DUPLICATE_ENTRY);

  // Map fixed Duplicate input cells into the stateless duplicate scoring function.
  return {
    boardNumber: sheet.getRange(DUPLICATE_INPUT_CELLS.boardNumber).getValue(),
    declarer: sheet.getRange(DUPLICATE_INPUT_CELLS.declarer).getValue(),
    vulnerability: sheet.getRange(DUPLICATE_INPUT_CELLS.vulnerability).getValue() || "Auto",
    level: sheet.getRange(DUPLICATE_INPUT_CELLS.level).getValue(),
    strain: sheet.getRange(DUPLICATE_INPUT_CELLS.strain).getValue(),
    doubleStatus: sheet.getRange(DUPLICATE_INPUT_CELLS.doubleStatus).getValue(),
    tricksTaken: sheet.getRange(DUPLICATE_INPUT_CELLS.tricksTaken).getValue(),
    notes: sheet.getRange(DUPLICATE_INPUT_CELLS.notes).getValue(),
  };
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

function clearDuplicateInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.DUPLICATE_ENTRY);

  // Preserve Auto vulnerability while clearing Duplicate fields that vary by board.
  sheet.getRangeList([
    DUPLICATE_INPUT_CELLS.boardNumber,
    DUPLICATE_INPUT_CELLS.declarer,
    DUPLICATE_INPUT_CELLS.level,
    DUPLICATE_INPUT_CELLS.strain,
    DUPLICATE_INPUT_CELLS.doubleStatus,
    DUPLICATE_INPUT_CELLS.tricksTaken,
    DUPLICATE_INPUT_CELLS.notes,
  ]).clearContent();
  sheet.getRange(DUPLICATE_INPUT_CELLS.vulnerability).setValue("Auto");
}

function resetActionCell_(modeKey) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SCORING_MODES[modeKey].entrySheet);
  if (!sheet) {
    return;
  }
  sheet.getRange(ACTION_CELLS.action).setValue("Ready");
}

function setActionStatus_(modeKey, message) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SCORING_MODES[modeKey].entrySheet);
  if (!sheet) {
    return;
  }

  // Put trigger and menu feedback in a cell so Android users see the result.
  sheet.getRange(ACTION_CELLS.status).setValue(new Date().toLocaleString() + " - " + message);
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

function appendDuplicateResultRow_(result) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DUPLICATE_RESULTS);

  // Keep the row order aligned with DUPLICATE_RESULT_HEADERS for reliable summaries.
  sheet.appendRow([
    new Date(),
    result.boardNumber,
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
    result.rawScoreForDeclarer,
    result.contractPoints,
    result.overtricks,
    result.penalty,
    result.insult,
    result.gameOrPartscoreBonus,
    result.slam,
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

function readDuplicateResults_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DUPLICATE_RESULTS);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return [];
  }

  // Convert Duplicate result rows into summary-ready result objects.
  return values.slice(1)
    .filter(function (row) {
      return row[1] !== "";
    })
    .map(function (row) {
      return {
        boardNumber: row[1],
        declarer: row[2],
        declaringSide: row[3],
        vulnerability: row[4],
        level: row[5],
        strain: row[6],
        doubleStatus: row[7],
        tricksTaken: row[8],
        requiredTricks: row[9],
        made: row[10],
        scoreForNS: Number(row[11] || 0),
        scoreForEW: Number(row[12] || 0),
        rawScoreForDeclarer: Number(row[13] || 0),
        contractPoints: Number(row[14] || 0),
        overtricks: Number(row[15] || 0),
        penalty: Number(row[16] || 0),
        insult: Number(row[17] || 0),
        gameOrPartscoreBonus: Number(row[18] || 0),
        slam: Number(row[19] || 0),
        notes: row[20] || "",
        reversed: row[21],
      };
    });
}

function findLastActiveRubberDealRow_(sheet, rubberId) {
  var lastRow = sheet.getLastRow();

  // Walk backward so undo always targets the latest active Rubber deal.
  for (var row = lastRow; row >= 2; row -= 1) {
    var rowRubberId = sheet.getRange(row, 2).getValue();
    var reversed = sheet.getRange(row, RUBBER_DEAL_HEADERS.indexOf("Reversed") + 1).getValue();
    if (rowRubberId === rubberId && reversed !== true) {
      return row;
    }
  }
  return null;
}

function findLastActiveDuplicateResultRow_(sheet) {
  var lastRow = sheet.getLastRow();

  // Walk backward so undo always targets the latest active Duplicate result.
  for (var row = lastRow; row >= 2; row -= 1) {
    var boardNumber = sheet.getRange(row, 2).getValue();
    var reversed = sheet.getRange(row, DUPLICATE_RESULT_HEADERS.indexOf("Reversed") + 1).getValue();
    if (boardNumber !== "" && reversed !== true) {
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

  styleScorepad_(sheet, "A1:E1", ["A5:C5", "A10:C10", "A17:F17"]);
  sheet.getRange("B11:C14").setNumberFormat("#,##0");
}

function renderDuplicateScorepad_(results) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DUPLICATE_SCOREPAD);
  var summary = BridgeScoring.summarizeDuplicateResults(results);
  sheet.clear();

  // Render raw Duplicate contract scores without matchpoint or IMP comparison.
  sheet.getRange("A1:F1").merge().setValue("Bridge Score Genie - Duplicate Scorepad");
  sheet.getRange("A3:F6").setValues([
    ["Result Count", summary.resultCount, "", "Unique Boards", summary.boardCount, ""],
    ["Total NS Raw", summary.totalNS, "", "Total EW Raw", summary.totalEW, ""],
    ["Scoring Layer", "Contract Score", "", "Comparison", "Not yet applied", ""],
    ["", "", "", "", "", ""],
  ]);
  sheet.getRange("A8:H8").setValues([["Board #", "Declarer", "Contract", "Vulnerability", "Tricks", "NS Score", "EW Score", "Notes"]]);

  var recentResults = summary.recentResults.map(function (result) {
    return [
      result.boardNumber,
      result.declarer,
      result.level + " " + result.strain + " " + result.doubleStatus,
      result.vulnerability,
      result.tricksTaken,
      result.scoreForNS,
      result.scoreForEW,
      result.notes,
    ];
  });
  if (recentResults.length > 0) {
    sheet.getRange(9, 1, recentResults.length, 8).setValues(recentResults);
  }

  styleScorepad_(sheet, "A1:F1", ["A8:H8"]);
  sheet.getRange("B4:E4").setNumberFormat("#,##0");
  sheet.getRange("F9:G40").setNumberFormat("#,##0");
}

function styleScorepad_(sheet, titleRange, headerRanges) {
  // Apply shared scorepad styling for consistent Rubber and Duplicate views.
  sheet.getRange(titleRange).setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  headerRanges.forEach(function (range) {
    sheet.getRange(range).setFontWeight("bold").setBackground("#D9EAF7");
  });
  sheet.setColumnWidths(1, 8, 150);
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
