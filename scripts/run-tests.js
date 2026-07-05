const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const enginePath = path.join(__dirname, "..", "appsscript", "ScoringEngine.gs");
const source = fs.readFileSync(enginePath, "utf8");
const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "ScoringEngine.gs" });
const sheetServicePath = path.join(__dirname, "..", "appsscript", "SheetService.gs");
const sheetServiceSource = fs.readFileSync(sheetServicePath, "utf8");
vm.runInContext(sheetServiceSource, sandbox, { filename: "SheetService.gs" });

const BridgeScoring = sandbox.BridgeScoring;

function score(input, state, options = { honorsEnabled: true }) {
  return BridgeScoring.scoreDeal(input, state, options);
}

function scoreChicago(input, state, options = { honorsEnabled: true }) {
  return BridgeScoring.scoreChicagoDeal(input, state, options);
}

function breakdownRow(dealScore, component) {
  return dealScore.breakdownRows.find((row) => row.component === component);
}

function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

test("scores a made 4 Hearts contract as game", () => {
  const state = BridgeScoring.createInitialState("R-0001");
  const result = score({
    declaringTeam: "Team A",
    level: 4,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 10,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.belowLine, 120);
  assert.equal(result.dealScore.gameCompleted, true);
  assert.equal(result.state.gamesWon["Team A"], 1);
  assert.equal(result.state.totalBelowLine["Team A"], 120);
});

test("explains Rubber contract points and game progress", () => {
  const state = BridgeScoring.createInitialState("R-0001");
  const result = score({
    declaringTeam: "Team A",
    level: 4,
    strain: "Spades",
    doubleStatus: "Undoubled",
    tricksTaken: 10,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(breakdownRow(result.dealScore, "Contract points").calculation, "4 x 30");
  assert.equal(breakdownRow(result.dealScore, "Contract points").points, 120);
  assert.match(breakdownRow(result.dealScore, "Game progress").note, /no separate game bonus/i);
  assert.equal(breakdownRow(result.dealScore, "Deal total").points, 120);
});

test("loads Apps Script sheet service functions", () => {
  assert.equal(typeof sandbox.setupWorkbook, "function");
  assert.equal(typeof sandbox.submitDealFromSheet, "function");
  assert.equal(typeof sandbox.submitRubberScoreFromSheet, "function");
  assert.equal(typeof sandbox.submitChicagoScoreFromSheet, "function");
  assert.equal(typeof sandbox.undoLastRubberScore, "function");
  assert.equal(typeof sandbox.undoLastChicagoScore, "function");
  assert.equal(typeof sandbox.installActionTrigger, "function");
  assert.equal(typeof sandbox.installMobileTrigger, "function");
  assert.equal(typeof sandbox.handleSheetEdit, "function");
  assert.equal(typeof sandbox.clearEverythingWithConfirmation, "function");
});

test("scores undoubled not vulnerable undertricks for defenders", () => {
  const state = BridgeScoring.createInitialState("R-0001");
  const result = score({
    declaringTeam: "Team A",
    level: 3,
    strain: "No Trump",
    doubleStatus: "Undoubled",
    tricksTaken: 7,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.made, false);
  assert.equal(result.dealScore.penalty, 100);
  assert.equal(result.state.aboveLine["Team B"], 100);
});

test("scores doubled vulnerable undertricks", () => {
  let state = BridgeScoring.createInitialState("R-0001");
  state.gamesWon["Team A"] = 1;

  const result = score({
    declaringTeam: "Team A",
    level: 4,
    strain: "Spades",
    doubleStatus: "Doubled",
    tricksTaken: 7,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.vulnerable, true);
  assert.equal(result.dealScore.penalty, 800);
  assert.equal(result.state.aboveLine["Team B"], 800);
});

test("scores doubled made overtricks and insult", () => {
  const state = BridgeScoring.createInitialState("R-0001");
  const result = score({
    declaringTeam: "Team B",
    level: 2,
    strain: "Spades",
    doubleStatus: "Doubled",
    tricksTaken: 9,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.belowLine, 120);
  assert.equal(result.dealScore.overtricks, 100);
  assert.equal(result.dealScore.insult, 50);
  assert.equal(result.state.gamesWon["Team B"], 1);
});

test("scores honors when honors mode is on", () => {
  const state = BridgeScoring.createInitialState("R-0001");
  const result = score({
    declaringTeam: "Team A",
    level: 1,
    strain: "Clubs",
    doubleStatus: "Undoubled",
    tricksTaken: 7,
    honorsTeam: "Team B",
    honorsType: "Five Trump Honors",
  }, state);

  assert.equal(result.dealScore.honors, 150);
  assert.equal(result.state.aboveLine["Team B"], 150);
});

test("rejects honors when honors mode is off", () => {
  const state = BridgeScoring.createInitialState("R-0001");

  assert.throws(() => score({
    declaringTeam: "Team A",
    level: 1,
    strain: "Clubs",
    doubleStatus: "Undoubled",
    tricksTaken: 7,
    honorsTeam: "Team A",
    honorsType: "Four Trump Honors",
  }, state, { honorsEnabled: false }), /Honors are disabled/);
});

test("scores slow rubber bonus after both sides have a game", () => {
  let state = BridgeScoring.createInitialState("R-0001");
  state = score({
    declaringTeam: "Team A",
    level: 4,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 10,
    honorsTeam: "None",
    honorsType: "None",
  }, state).state;
  state = score({
    declaringTeam: "Team B",
    level: 4,
    strain: "Spades",
    doubleStatus: "Undoubled",
    tricksTaken: 10,
    honorsTeam: "None",
    honorsType: "None",
  }, state).state;
  const result = score({
    declaringTeam: "Team A",
    level: 3,
    strain: "No Trump",
    doubleStatus: "Undoubled",
    tricksTaken: 9,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.rubberCompleted, true);
  assert.equal(result.dealScore.rubberBonus, 500);
  assert.equal(result.state.completed, true);
  assert.equal(result.state.winner, "Team A");
});

test("scores fast rubber bonus when opponents have no game", () => {
  let state = BridgeScoring.createInitialState("R-0001");
  state = score({
    declaringTeam: "Team A",
    level: 4,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 10,
    honorsTeam: "None",
    honorsType: "None",
  }, state).state;
  const result = score({
    declaringTeam: "Team A",
    level: 3,
    strain: "No Trump",
    doubleStatus: "Undoubled",
    tricksTaken: 9,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.rubberCompleted, true);
  assert.equal(result.dealScore.rubberBonus, 700);
  assert.equal(result.state.aboveLine["Team A"], 700);
});

test("resolves Chicago vulnerability from deal and dealer", () => {
  assert.equal(BridgeScoring.getChicagoVulnerability(1, "N"), "None");
  assert.equal(BridgeScoring.getChicagoVulnerability(2, "E"), "EW");
  assert.equal(BridgeScoring.getChicagoVulnerability(3, "S"), "NS");
  assert.equal(BridgeScoring.getChicagoVulnerability(4, "W"), "Both");
});

test("scores Chicago first-deal partscore without bonus", () => {
  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 1,
    dealer: "N",
    declarer: "N",
    level: 2,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, BridgeScoring.createInitialChicagoSetState(1));

  assert.equal(result.dealScore.contractPoints, 60);
  assert.equal(result.dealScore.partscoreBonus, 0);
  assert.equal(result.dealScore.scoreForNS, 60);
  assert.equal(result.state.currentPartscore.NS, 60);
});

test("scores Chicago carryover partscore completing game", () => {
  let state = BridgeScoring.createInitialChicagoSetState(1);
  state = scoreChicago({
    setNumber: 1,
    dealNumber: 1,
    dealer: "N",
    declarer: "N",
    level: 2,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, state).state;
  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 2,
    dealer: "E",
    declarer: "S",
    level: 2,
    strain: "Diamonds",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(result.dealScore.vulnerability, "EW");
  assert.equal(result.dealScore.contractPoints, 40);
  assert.equal(result.dealScore.gameCompleted, true);
  assert.equal(result.dealScore.gameBonus, 300);
  assert.equal(result.dealScore.scoreForNS, 340);
  assert.equal(result.state.currentPartscore.NS, 0);
});

test("explains Chicago carryover and vulnerable game bonus", () => {
  let state = BridgeScoring.createInitialChicagoSetState(1);
  state = scoreChicago({
    setNumber: 1,
    dealNumber: 1,
    dealer: "N",
    declarer: "N",
    level: 2,
    strain: "Spades",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, state).state;

  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 2,
    dealer: "N",
    declarer: "N",
    level: 2,
    strain: "Hearts",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, state);

  assert.equal(breakdownRow(result.dealScore, "Game check").calculation, "60 carryover + 60 contract = 120");
  assert.equal(breakdownRow(result.dealScore, "Game bonus").calculation, "Vulnerable game");
  assert.equal(breakdownRow(result.dealScore, "Game bonus").points, 500);
  assert.equal(breakdownRow(result.dealScore, "Carryover after deal").calculation, "NS 0 / EW 0");
});

test("scores Chicago final-deal partscore bonus", () => {
  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 4,
    dealer: "W",
    declarer: "E",
    level: 2,
    strain: "Clubs",
    doubleStatus: "Undoubled",
    tricksTaken: 8,
    honorsTeam: "None",
    honorsType: "None",
  }, BridgeScoring.createInitialChicagoSetState(1));

  assert.equal(result.dealScore.vulnerability, "Both");
  assert.equal(result.dealScore.contractPoints, 40);
  assert.equal(result.dealScore.partscoreBonus, 100);
  assert.equal(result.dealScore.scoreForEW, 140);
  assert.equal(result.state.completed, true);
});

test("scores Chicago vulnerable doubled undertricks", () => {
  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 4,
    dealer: "W",
    declarer: "W",
    level: 4,
    strain: "Spades",
    doubleStatus: "Doubled",
    tricksTaken: 7,
    honorsTeam: "None",
    honorsType: "None",
  }, BridgeScoring.createInitialChicagoSetState(1));

  assert.equal(result.dealScore.vulnerability, "Both");
  assert.equal(result.dealScore.penalty, 800);
  assert.equal(result.dealScore.scoreForNS, 800);
});

test("scores Chicago honors when honors mode is on", () => {
  const result = scoreChicago({
    setNumber: 1,
    dealNumber: 1,
    dealer: "N",
    declarer: "S",
    level: 1,
    strain: "Spades",
    doubleStatus: "Undoubled",
    tricksTaken: 7,
    honorsTeam: "EW",
    honorsType: "Four Trump Honors",
  }, BridgeScoring.createInitialChicagoSetState(1));

  assert.equal(result.dealScore.honors, 100);
  assert.equal(result.dealScore.scoreForEW, 100);
});

test("suggests next Chicago set, deal, and dealer", () => {
  const plain = (value) => JSON.parse(JSON.stringify(value));

  assert.deepEqual(plain(BridgeScoring.suggestNextChicagoDeal([])), { setNumber: 1, dealNumber: 1, dealer: "N" });
  assert.deepEqual(plain(BridgeScoring.suggestNextChicagoDeal([
    { setNumber: 1, dealNumber: 1, dealer: "N", reversed: false },
  ])), { setNumber: 1, dealNumber: 2, dealer: "E" });
  assert.deepEqual(plain(BridgeScoring.suggestNextChicagoDeal([
    { setNumber: 1, dealNumber: 4, dealer: "W", reversed: false },
  ])), { setNumber: 2, dealNumber: 1, dealer: "N" });
});

test("allows Chicago resubmit after a reversed duplicate deal", () => {
  assert.doesNotThrow(() => sandbox.assertUniqueChicagoDeal_([
    { setNumber: 1, dealNumber: 2, reversed: true },
    { setNumber: 1, dealNumber: 2, reversed: "TRUE" },
  ], { setNumber: 1, dealNumber: 2 }));

  assert.throws(() => sandbox.assertUniqueChicagoDeal_([
    { setNumber: 1, dealNumber: 2, reversed: false },
  ], { setNumber: 1, dealNumber: 2 }), /already exists/);
});

test("finds the latest active Chicago row after text or boolean reversals", () => {
  const setColumn = sandbox.CHICAGO_RESULT_HEADERS.indexOf("Set #");
  const reversedColumn = sandbox.CHICAGO_RESULT_HEADERS.indexOf("Reversed");
  const row = (setNumber, reversed) => {
    const values = new Array(sandbox.CHICAGO_RESULT_HEADERS.length).fill("");
    values[setColumn] = setNumber;
    values[reversedColumn] = reversed;
    return values;
  };
  const fakeSheet = (rows) => ({
    getLastRow: () => rows.length,
    getRange: (sheetRow, column) => ({
      getValue: () => rows[sheetRow - 1][column - 1],
    }),
  });

  assert.equal(sandbox.findLastActiveChicagoResultRow_(fakeSheet([
    new Array(sandbox.CHICAGO_RESULT_HEADERS.length).fill(""),
    row(1, true),
    row(1, "TRUE"),
    row(2, false),
  ])), 4);
  assert.equal(sandbox.findLastActiveChicagoResultRow_(fakeSheet([
    new Array(sandbox.CHICAGO_RESULT_HEADERS.length).fill(""),
    row(1, true),
    row(1, "TRUE"),
  ])), null);
});

test("replays Chicago sets from non-reversed ledger deals", () => {
  const state = BridgeScoring.replayChicagoDeals([
    {
      setNumber: 1,
      dealNumber: 1,
      dealer: "N",
      declarer: "N",
      level: 4,
      strain: "Hearts",
      doubleStatus: "Undoubled",
      tricksTaken: 10,
      honorsTeam: "None",
      honorsType: "None",
      reversed: true,
    },
    {
      setNumber: 1,
      dealNumber: 1,
      dealer: "N",
      declarer: "E",
      level: 1,
      strain: "No Trump",
      doubleStatus: "Undoubled",
      tricksTaken: 7,
      honorsTeam: "None",
      honorsType: "None",
      reversed: false,
    },
  ], { honorsEnabled: true });
  const summary = BridgeScoring.summarizeChicagoState(state);

  assert.equal(summary.resultCount, 1);
  assert.equal(summary.currentSetTotalEW, 40);
  assert.equal(summary.currentSetPartscoreEW, 40);
});

test("replays non-reversed ledger deals", () => {
  const state = BridgeScoring.replayDeals([
    {
      declaringTeam: "Team A",
      level: 4,
      strain: "Hearts",
      doubleStatus: "Undoubled",
      tricksTaken: 10,
      honorsTeam: "None",
      honorsType: "None",
      reversed: true,
    },
    {
      declaringTeam: "Team B",
      level: 2,
      strain: "Spades",
      doubleStatus: "Undoubled",
      tricksTaken: 8,
      honorsTeam: "None",
      honorsType: "None",
      reversed: false,
    },
  ], "R-0001", { honorsEnabled: true });

  assert.equal(state.deals.length, 1);
  assert.equal(state.totalBelowLine["Team A"], 0);
  assert.equal(state.totalBelowLine["Team B"], 60);
});

console.log("All scoring tests passed.");
