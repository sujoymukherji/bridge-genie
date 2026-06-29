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

test("loads Apps Script sheet service functions", () => {
  assert.equal(typeof sandbox.setupWorkbook, "function");
  assert.equal(typeof sandbox.submitDealFromSheet, "function");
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
