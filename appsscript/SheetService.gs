var SHEETS = {
  ENTER_DEAL: "Enter Deal",
  SCOREPAD: "Scorepad",
  DEALS: "Deals",
  RUBBERS: "Rubbers",
  CONFIG: "Config",
  RULES: "Rules",
  AUDIT: "Audit",
};

var INPUT_CELLS = {
  declaringTeam: "B4",
  level: "B5",
  strain: "B6",
  doubleStatus: "B7",
  tricksTaken: "B8",
  honorsTeam: "B9",
  honorsType: "B10",
  notes: "B11",
};

var ACTION_CELLS = {
  action: "B13",
  clearConfirmation: "B14",
  status: "B15",
};

var ACTION_VALUES = [
  "Ready",
  "Submit Deal",
  "Undo Last Deal",
  "Start New Rubber",
  "Validate / Recompute",
  "Clear Everything",
];

var CLEAR_CONFIRMATION_TEXT = "CLEAR EVERYTHING";

var DEAL_HEADERS = [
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

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Bridge Score Genie")
    .addItem("Submit Deal", "submitDealFromSheet")
    .addItem("Undo Last Deal", "undoLastDeal")
    .addItem("Start New Rubber", "startNewRubber")
    .addSeparator()
    .addItem("Validate / Recompute", "validateAndRecompute")
    .addItem("Clear Everything", "clearEverythingWithConfirmation")
    .addSeparator()
    .addItem("Install Edit Trigger", "installActionTrigger")
    .addItem("Setup Workbook", "setupWorkbook")
    .addToUi();
}

function setupWorkbook() {
  initializeWorkbook_(false);
  validateAndRecomputeFromSheet_();
  setActionStatus_("Workbook ready. Use Action to score from desktop or mobile.");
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
  setActionStatus_("Edit trigger installed. Use the Action cell on desktop or mobile.");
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

  // Only the Enter Deal action cell should invoke scorebook actions.
  var range = event.range;
  var sheet = range.getSheet();
  if (sheet.getName() !== SHEETS.ENTER_DEAL || range.getA1Notation() !== ACTION_CELLS.action) {
    return;
  }

  var action = String(event.value || range.getValue() || "").trim();
  if (!action || action === "Ready") {
    return;
  }

  runActionCellCommand_(action);
}

function initializeWorkbook_(resetData) {
  var spreadsheet = SpreadsheetApp.getActive();

  // Create required sheets first so validation and formulas can point at stable tabs.
  Object.keys(SHEETS).forEach(function (key) {
    getOrCreateSheet_(spreadsheet, SHEETS[key]);
  });

  setupConfigSheet_(spreadsheet, resetData);
  setupEnterDealSheet_(spreadsheet, resetData);
  setupDealsSheet_(spreadsheet, resetData);
  setupRubbersSheet_(spreadsheet, resetData);
  setupRulesSheet_(spreadsheet);
  setupAuditSheet_(spreadsheet, resetData);
}

function submitDealFromSheet() {
  try {
    var message = executeLockedAction_(submitDeal_);
    setActionStatus_(message);
  } catch (error) {
    setActionStatus_("Submit Deal failed: " + error.message);
    SpreadsheetApp.getUi().alert("Submit Deal failed: " + error.message);
    throw error;
  }
}

function undoLastDeal() {
  try {
    var message = executeLockedAction_(undoLastDeal_);
    setActionStatus_(message);
  } catch (error) {
    setActionStatus_("Undo Last Deal failed: " + error.message);
    SpreadsheetApp.getUi().alert("Undo Last Deal failed: " + error.message);
    throw error;
  }
}

function startNewRubber() {
  try {
    var message = executeLockedAction_(startNewRubber_);
    setActionStatus_(message);
  } catch (error) {
    setActionStatus_("Start New Rubber failed: " + error.message);
    SpreadsheetApp.getUi().alert("Start New Rubber failed: " + error.message);
    throw error;
  }
}

function validateAndRecompute() {
  try {
    var message = executeLockedAction_(validateAndRecomputeFromSheet_);
    setActionStatus_(message);
  } catch (error) {
    setActionStatus_("Validate / Recompute failed: " + error.message);
    SpreadsheetApp.getUi().alert("Validate / Recompute failed: " + error.message);
    throw error;
  }
}

function validateAndRecomputeFromSheet_() {
  var currentRubberId = getCurrentRubberId_();
  var config = getConfig_();
  var state = BridgeScoring.replayDeals(readDealsForRubber_(currentRubberId), currentRubberId, config);

  // Re-render all derived views from the append-only ledger.
  renderScorepad_(state);
  updateRubbers_(state);
  logAudit_("Validate / Recompute", "Recomputed " + currentRubberId + " from ledger.");
  return "Recomputed " + currentRubberId + " from ledger.";
}

function clearEverythingWithConfirmation() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.alert(
    "Clear Everything",
    "This will clear all deals, rubbers, scorepad totals, and audit entries. Continue?",
    ui.ButtonSet.YES_NO
  );
  if (response !== ui.Button.YES) {
    return;
  }

  var message = executeLockedAction_(clearEverything_);
  setActionStatus_(message);
}

function submitDeal_() {
  var spreadsheet = SpreadsheetApp.getActive();
  var config = getConfig_();
  var currentRubberId = getCurrentRubberId_();
  var activeDeals = readDealsForRubber_(currentRubberId);
  var state = BridgeScoring.replayDeals(activeDeals, currentRubberId, config);

  // Read the form after replay so we can reject submissions against completed rubbers.
  var input = readDealInput_(spreadsheet);
  var result = BridgeScoring.scoreDeal(input, state, config);

  appendDealRow_(result.dealScore);
  renderScorepad_(result.state);
  updateRubbers_(result.state);
  clearDealInput_(spreadsheet);
  logAudit_("Submit Deal", "Deal " + result.dealScore.dealNumber + " scored for " + result.dealScore.scoreSide + ".");
  return "Deal " + result.dealScore.dealNumber + " scored for " + result.dealScore.scoreSide + ".";
}

function undoLastDeal_() {
  var dealsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DEALS);
  var currentRubberId = getCurrentRubberId_();
  var lastRow = findLastActiveDealRow_(dealsSheet, currentRubberId);
  if (!lastRow) {
    throw new Error("No active deal found for the current rubber.");
  }

  // Mark the row reversed instead of deleting it so the audit trail stays intact.
  dealsSheet.getRange(lastRow, DEAL_HEADERS.indexOf("Reversed") + 1).setValue(true);
  validateAndRecomputeFromSheet_();
  logAudit_("Undo Last Deal", "Reversed ledger row " + lastRow + ".");
  return "Reversed the latest active deal for " + currentRubberId + ".";
}

function startNewRubber_() {
  var spreadsheet = SpreadsheetApp.getActive();
  var configSheet = spreadsheet.getSheetByName(SHEETS.CONFIG);
  var nextRubberId = createNextRubberId_();

  // Store the new active rubber id in Config and render a clean scorepad.
  configSheet.getRange("B4").setValue(nextRubberId);
  renderScorepad_(BridgeScoring.createInitialState(nextRubberId));
  clearDealInput_(spreadsheet);
  logAudit_("Start New Rubber", "Started " + nextRubberId + ".");
  return "Started " + nextRubberId + ".";
}

function clearEverything_() {
  // Clear owned data sheets and return the workbook to its initial rubber.
  initializeWorkbook_(true);
  renderScorepad_(BridgeScoring.createInitialState("R-0001"));
  setActionStatus_("Workbook data cleared.");
  logAudit_("Clear Everything", "Workbook data cleared.");
  return "Workbook data cleared.";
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

function runActionCellCommand_(action) {
  try {
    setActionStatus_("Running: " + action);
    var message = executeLockedAction_(function () {
      return performActionCellCommand_(action);
    });
    resetActionCell_();
    setActionStatus_(message);
  } catch (error) {
    resetActionCell_();
    setActionStatus_("Action failed: " + error.message);
    logAudit_("Action Failed", action + ": " + error.message);
  }
}

function performActionCellCommand_(action) {
  // Route sheet-native action values to the same core functions used by the menu.
  if (action === "Submit Deal") {
    return submitDeal_();
  }
  if (action === "Undo Last Deal") {
    return undoLastDeal_();
  }
  if (action === "Start New Rubber") {
    return startNewRubber_();
  }
  if (action === "Validate / Recompute") {
    return validateAndRecomputeFromSheet_();
  }
  if (action === "Clear Everything") {
    return clearEverythingFromActionCell_();
  }
  throw new Error("Unsupported action: " + action + ".");
}

function clearEverythingFromActionCell_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.ENTER_DEAL);
  var confirmation = String(sheet.getRange(ACTION_CELLS.clearConfirmation).getValue() || "").trim();
  if (confirmation !== CLEAR_CONFIRMATION_TEXT) {
    throw new Error("Type " + CLEAR_CONFIRMATION_TEXT + " in " + ACTION_CELLS.clearConfirmation + " before clearing everything.");
  }
  sheet.getRange(ACTION_CELLS.clearConfirmation).clearContent();
  return clearEverything_();
}

function getOrCreateSheet_(spreadsheet, name) {
  return spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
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

function setupEnterDealSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.ENTER_DEAL);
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
    status: "Workbook ready. Use Action to score from desktop or mobile.",
  };

  // Preserve an in-progress form when setup is used to repair workbook structure.
  if (!resetData && sheet.getLastRow() >= 11) {
    Object.keys(INPUT_CELLS).forEach(function (key) {
      existing[key] = sheet.getRange(INPUT_CELLS[key]).getValue();
    });
    if (sheet.getLastRow() >= 15) {
      existing.action = sheet.getRange(ACTION_CELLS.action).getValue() || "Ready";
      existing.clearConfirmation = sheet.getRange(ACTION_CELLS.clearConfirmation).getValue() || "";
      existing.status = sheet.getRange(ACTION_CELLS.status).getValue() || existing.status;
    }
    existing.honorsTeam = existing.honorsTeam || "None";
    existing.honorsType = existing.honorsType || "None";
  }

  sheet.clear();

  // Lay out the fixed form cells used by submitDealFromSheet.
  sheet.getRange("A1:D1").merge().setValue("Bridge Score Genie - Enter Deal");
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
    ["Fill the deal fields, then set Action to Submit Deal."],
    ["The installable edit trigger makes Action work on desktop and mobile."],
    ["Honor Mode defaults to ON in Config."],
    ["Undo Last Deal reverses the latest active ledger row."],
    ["Start New Rubber preserves history and begins the next rubber."],
    ["Clear Everything requires typing CLEAR EVERYTHING first."],
    ["Status shows success or validation errors after each action."],
    ["The Deals sheet is the source of truth."],
  ]);

  sheet.getRange("A1:D1").setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A3:B3").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange("A13:B15").setBackground("#F6F8FA");
  sheet.getRange("B15").setWrap(true);
  sheet.getRange("D3:D10").setWrap(true).setBackground("#F6F8FA");
  sheet.setColumnWidths(1, 1, 160);
  sheet.setColumnWidths(2, 1, 180);
  sheet.setColumnWidths(4, 1, 360);
  sheet.setFrozenRows(3);

  // Add validation lists so players can enter standard scoreable values.
  sheet.getRange(INPUT_CELLS.declaringTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Team A", "Team B"], true).build());
  sheet.getRange(INPUT_CELLS.level).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 7).build());
  sheet.getRange(INPUT_CELLS.strain).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Clubs", "Diamonds", "Hearts", "Spades", "No Trump"], true).build());
  sheet.getRange(INPUT_CELLS.doubleStatus).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Undoubled", "Doubled", "Redoubled"], true).build());
  sheet.getRange(INPUT_CELLS.tricksTaken).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 13).build());
  sheet.getRange(INPUT_CELLS.honorsTeam).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Team A", "Team B"], true).build());
  sheet.getRange(INPUT_CELLS.honorsType).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["None", "Four Trump Honors", "Five Trump Honors", "Four Aces at No Trump"], true).build());
  sheet.getRange(ACTION_CELLS.action).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACTION_VALUES, true).build());
}

function setupDealsSheet_(spreadsheet, resetData) {
  var sheet = spreadsheet.getSheetByName(SHEETS.DEALS);
  if (resetData) {
    sheet.clear();
  }

  // The ledger is append-only and should remain easy to audit.
  sheet.getRange(1, 1, 1, DEAL_HEADERS.length).setValues([DEAL_HEADERS]);
  sheet.getRange(1, 1, 1, DEAL_HEADERS.length).setFontWeight("bold").setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, DEAL_HEADERS.length);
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

  // Store a compact in-workbook reference so users can audit the score.
  sheet.getRange("A1:C14").setValues([
    ["Rubber Bridge Scoring Reference", "", ""],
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
  ]);
  sheet.getRange("A1:C1").merge().setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A2:C2").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.setColumnWidths(1, 1, 170);
  sheet.setColumnWidths(2, 1, 340);
  sheet.setColumnWidths(3, 1, 340);
  sheet.getRange("A1:C14").setWrap(true);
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
  sheet.setColumnWidths(3, 1, 520);
}

function readDealInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.ENTER_DEAL);

  // Map fixed input cells into the scoring engine's generic input structure.
  return {
    declaringTeam: sheet.getRange(INPUT_CELLS.declaringTeam).getValue(),
    level: sheet.getRange(INPUT_CELLS.level).getValue(),
    strain: sheet.getRange(INPUT_CELLS.strain).getValue(),
    doubleStatus: sheet.getRange(INPUT_CELLS.doubleStatus).getValue(),
    tricksTaken: sheet.getRange(INPUT_CELLS.tricksTaken).getValue(),
    honorsTeam: sheet.getRange(INPUT_CELLS.honorsTeam).getValue() || "None",
    honorsType: sheet.getRange(INPUT_CELLS.honorsType).getValue() || "None",
    notes: sheet.getRange(INPUT_CELLS.notes).getValue(),
  };
}

function clearDealInput_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SHEETS.ENTER_DEAL);

  // Preserve dropdown defaults while clearing fields that vary by hand.
  sheet.getRangeList([
    INPUT_CELLS.declaringTeam,
    INPUT_CELLS.level,
    INPUT_CELLS.strain,
    INPUT_CELLS.doubleStatus,
    INPUT_CELLS.tricksTaken,
    INPUT_CELLS.notes,
  ]).clearContent();
  sheet.getRange(INPUT_CELLS.honorsTeam).setValue("None");
  sheet.getRange(INPUT_CELLS.honorsType).setValue("None");
}

function resetActionCell_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.ENTER_DEAL);
  if (!sheet) {
    return;
  }
  sheet.getRange(ACTION_CELLS.action).setValue("Ready");
}

function setActionStatus_(message) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.ENTER_DEAL);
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
  var dealsSheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DEALS);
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

function appendDealRow_(dealScore) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DEALS);

  // Keep the row order aligned with DEAL_HEADERS for reliable replay.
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

function readDealsForRubber_(rubberId) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DEALS);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return [];
  }

  // Convert ledger rows back into scoreable input objects for replay.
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

function findLastActiveDealRow_(sheet, rubberId) {
  var lastRow = sheet.getLastRow();

  // Walk backward so undo always targets the latest active deal in the current rubber.
  for (var row = lastRow; row >= 2; row -= 1) {
    var rowRubberId = sheet.getRange(row, 2).getValue();
    var reversed = sheet.getRange(row, DEAL_HEADERS.indexOf("Reversed") + 1).getValue();
    if (rowRubberId === rubberId && reversed !== true) {
      return row;
    }
  }
  return null;
}

function renderScorepad_(state) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.SCOREPAD);
  var summary = BridgeScoring.summarizeState(state);
  sheet.clear();

  // Render a compact current-rubber scorepad from derived state.
  sheet.getRange("A1:E1").merge().setValue("Bridge Score Genie - Current Rubber");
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

  sheet.getRange("A1:E1").setFontWeight("bold").setFontSize(14).setBackground("#1F4E79").setFontColor("#FFFFFF");
  sheet.getRange("A5:C5").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange("A10:C10").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange("A17:F17").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange("B11:C14").setNumberFormat("#,##0");
  sheet.setColumnWidths(1, 6, 150);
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
