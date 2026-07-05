var BridgeScoring = (function () {
  var SIDES = ["Team A", "Team B"];

  var STRAINS = {
    Clubs: { code: "C", family: "minor", firstOddTrick: 20, laterOddTrick: 20, overtrick: 20 },
    Diamonds: { code: "D", family: "minor", firstOddTrick: 20, laterOddTrick: 20, overtrick: 20 },
    Hearts: { code: "H", family: "major", firstOddTrick: 30, laterOddTrick: 30, overtrick: 30 },
    Spades: { code: "S", family: "major", firstOddTrick: 30, laterOddTrick: 30, overtrick: 30 },
    "No Trump": { code: "NT", family: "nt", firstOddTrick: 40, laterOddTrick: 30, overtrick: 30 },
  };

  var DOUBLE_MULTIPLIERS = {
    Undoubled: 1,
    Doubled: 2,
    Redoubled: 4,
  };

  var HONOR_SCORES = {
    None: 0,
    "Four Trump Honors": 100,
    "Five Trump Honors": 150,
    "Four Aces at No Trump": 150,
  };

  var DIRECTION_TO_SIDE = {
    N: "NS",
    S: "NS",
    E: "EW",
    W: "EW",
    North: "NS",
    South: "NS",
    East: "EW",
    West: "EW",
  };

  var CHICAGO_DIRECTIONS = ["N", "E", "S", "W"];
  var CHICAGO_SIDES = ["NS", "EW"];

  function createInitialState(rubberId) {
    return {
      rubberId: rubberId || "R-0001",
      completed: false,
      winner: "",
      nextDealNumber: 1,
      gamesWon: { "Team A": 0, "Team B": 0 },
      currentBelowLine: { "Team A": 0, "Team B": 0 },
      totalBelowLine: { "Team A": 0, "Team B": 0 },
      aboveLine: { "Team A": 0, "Team B": 0 },
      deals: [],
      messages: [],
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state || createInitialState()));
  }

  function otherSide(side) {
    return side === "Team A" ? "Team B" : "Team A";
  }

  function isVulnerable(state, side) {
    return (state.gamesWon[side] || 0) > 0;
  }

  function normalizeDealInput(input) {
    var normalized = {
      declaringTeam: String(input.declaringTeam || "").trim(),
      level: Number(input.level),
      strain: String(input.strain || "").trim(),
      doubleStatus: String(input.doubleStatus || "Undoubled").trim(),
      tricksTaken: Number(input.tricksTaken),
      honorsTeam: String(input.honorsTeam || "None").trim(),
      honorsType: String(input.honorsType || "None").trim(),
      notes: String(input.notes || "").trim(),
    };

    if (!normalized.honorsTeam) {
      normalized.honorsTeam = "None";
    }

    if (!normalized.honorsType) {
      normalized.honorsType = "None";
    }

    return normalized;
  }

  function validateDealInput(input, options) {
    var errors = [];
    var normalized = normalizeDealInput(input || {});
    var honorsEnabled = !options || options.honorsEnabled !== false;

    // Validate team, contract, and result fields before scoring touches state.
    if (SIDES.indexOf(normalized.declaringTeam) === -1) {
      errors.push("Declaring Team must be Team A or Team B.");
    }
    if (!Number.isInteger(normalized.level) || normalized.level < 1 || normalized.level > 7) {
      errors.push("Contract Level must be an integer from 1 to 7.");
    }
    if (!STRAINS[normalized.strain]) {
      errors.push("Strain must be Clubs, Diamonds, Hearts, Spades, or No Trump.");
    }
    if (!DOUBLE_MULTIPLIERS[normalized.doubleStatus]) {
      errors.push("Double Status must be Undoubled, Doubled, or Redoubled.");
    }
    if (!Number.isInteger(normalized.tricksTaken) || normalized.tricksTaken < 0 || normalized.tricksTaken > 13) {
      errors.push("Tricks Taken must be an integer from 0 to 13.");
    }

    // Validate honors only when the workbook-level honors mode allows them.
    if (!honorsEnabled && normalized.honorsType !== "None") {
      errors.push("Honors are disabled in Config.");
    }
    if (normalized.honorsType !== "None" && SIDES.indexOf(normalized.honorsTeam) === -1) {
      errors.push("Honors Team is required when Honors Type is not None.");
    }
    if (normalized.honorsType === "None" && normalized.honorsTeam !== "None") {
      errors.push("Honors Team must be None when Honors Type is None.");
    }
    if (!HONOR_SCORES.hasOwnProperty(normalized.honorsType)) {
      errors.push("Honors Type is not supported.");
    }
    if (normalized.honorsType === "Four Aces at No Trump" && normalized.strain !== "No Trump") {
      errors.push("Four Aces at No Trump can only be scored for a No Trump contract.");
    }
    if ((normalized.honorsType === "Four Trump Honors" || normalized.honorsType === "Five Trump Honors") && normalized.strain === "No Trump") {
      errors.push("Trump honors can only be scored for suit contracts.");
    }

    return { valid: errors.length === 0, errors: errors, deal: normalized };
  }

  function contractTrickPoints(level, strain) {
    var strainConfig = STRAINS[strain];
    if (strain === "No Trump") {
      return strainConfig.firstOddTrick + Math.max(level - 1, 0) * strainConfig.laterOddTrick;
    }
    return level * strainConfig.firstOddTrick;
  }

  function scoreUndoubledOvertricks(strain, overtricks) {
    return STRAINS[strain].overtrick * overtricks;
  }

  function scoreDoubledOvertricks(doubleStatus, vulnerable, overtricks) {
    var doubledValue = vulnerable ? 200 : 100;
    if (doubleStatus === "Redoubled") {
      doubledValue *= 2;
    }
    return doubledValue * overtricks;
  }

  function scoreUndertricks(doubleStatus, vulnerable, undertricks) {
    if (doubleStatus === "Undoubled") {
      return undertricks * (vulnerable ? 100 : 50);
    }

    // Compute doubled penalties first, then double them for redoubled contracts.
    var penalty = 0;
    if (vulnerable) {
      penalty = 200 + Math.max(undertricks - 1, 0) * 300;
    } else {
      if (undertricks >= 1) {
        penalty += 100;
      }
      if (undertricks >= 2) {
        penalty += Math.min(undertricks - 1, 2) * 200;
      }
      if (undertricks >= 4) {
        penalty += (undertricks - 3) * 300;
      }
    }

    return doubleStatus === "Redoubled" ? penalty * 2 : penalty;
  }

  function scoreSlam(level, vulnerable) {
    if (level === 6) {
      return vulnerable ? 750 : 500;
    }
    if (level === 7) {
      return vulnerable ? 1500 : 1000;
    }
    return 0;
  }

  function scoreHonors(deal, honorsEnabled) {
    if (!honorsEnabled || deal.honorsType === "None") {
      return 0;
    }
    return HONOR_SCORES[deal.honorsType] || 0;
  }

  function makeBreakdownRow(component, calculation, points, scoredTo, note) {
    return {
      component: component,
      calculation: calculation,
      points: points || 0,
      scoredTo: scoredTo || "-",
      note: note || "",
    };
  }

  function pluralizeTrick(count) {
    return Math.abs(Number(count)) === 1 ? "trick" : "tricks";
  }

  function contractBaseCalculation(level, strain) {
    if (strain === "No Trump") {
      return level === 1 ? "40" : "40 + " + (level - 1) + " x 30";
    }
    return level + " x " + STRAINS[strain].firstOddTrick;
  }

  function contractCalculation(level, strain, doubleStatus) {
    var calculation = contractBaseCalculation(level, strain);
    var multiplier = DOUBLE_MULTIPLIERS[doubleStatus] || 1;
    return multiplier === 1 ? calculation : "(" + calculation + ") x " + multiplier;
  }

  function contractNote(deal, scoringMode) {
    if (deal.strain === "No Trump") {
      return "No Trump scores 40 for the first contracted odd trick and 30 for each later odd trick in " + scoringMode + ".";
    }
    var family = STRAINS[deal.strain].family === "major" ? "major" : "minor";
    var doubledText = deal.doubleStatus === "Undoubled" ? "" : " " + deal.doubleStatus + " contracts multiply contract points by " + DOUBLE_MULTIPLIERS[deal.doubleStatus] + ".";
    return deal.strain + " is a " + family + " suit and scores " + STRAINS[deal.strain].firstOddTrick + " per contracted odd trick." + doubledText;
  }

  function overtrickCalculation(deal, overtricks, vulnerable) {
    if (overtricks <= 0) {
      return "0 overtricks";
    }
    if (deal.doubleStatus === "Undoubled") {
      return overtricks + " x " + STRAINS[deal.strain].overtrick;
    }
    var doubledValue = vulnerable ? 200 : 100;
    if (deal.doubleStatus === "Redoubled") {
      doubledValue *= 2;
    }
    return overtricks + " x " + doubledValue;
  }

  function overtrickNote(deal, overtricks, vulnerable) {
    if (overtricks <= 0) {
      return "The contract was made exactly, so there are no overtrick points.";
    }
    if (deal.doubleStatus === "Undoubled") {
      return "Undoubled overtricks score at the strain's normal trick value.";
    }
    return deal.doubleStatus + " overtricks depend on vulnerability; this side was " + (vulnerable ? "vulnerable" : "not vulnerable") + ".";
  }

  function undertrickCalculation(deal, undertricks, vulnerable) {
    return undertricks + " " + pluralizeTrick(undertricks) + " down, " + (vulnerable ? "vulnerable" : "not vulnerable") + ", " + deal.doubleStatus.toLowerCase();
  }

  function undertrickNote(deal, vulnerable) {
    if (deal.doubleStatus === "Undoubled") {
      return "When an undoubled contract fails, defenders score " + (vulnerable ? "100" : "50") + " per undertrick.";
    }
    if (vulnerable) {
      return deal.doubleStatus + " vulnerable penalties start at 200 for the first undertrick and 300 for each extra undertrick.";
    }
    return deal.doubleStatus + " not vulnerable penalties start at 100, then 200 for the second and third undertricks, then 300 each.";
  }

  function sumCalculation(values) {
    var nonZero = values.filter(function (value) {
      return Number(value) !== 0;
    });
    if (nonZero.length === 0) {
      return "0";
    }
    return nonZero.join(" + ");
  }

  function buildRubberBreakdownRows(data) {
    var rows = [];
    var deal = data.deal;
    var resultCalculation = deal.tricksTaken + " taken - " + data.requiredTricks + " required = " + data.trickDelta;

    // Explain the contract result before showing the scoring components.
    rows.push(makeBreakdownRow(
      "Contract result",
      resultCalculation,
      0,
      "-",
      data.made ? "The contract was made. Positive values here are overtricks." : "The contract failed. Negative values here are undertricks."
    ));

    if (data.made) {
      rows.push(makeBreakdownRow(
        "Contract points",
        contractCalculation(deal.level, deal.strain, deal.doubleStatus),
        data.contractPoints,
        deal.declaringTeam,
        contractNote(deal, "Rubber") + " Contract points go below the line."
      ));
      rows.push(makeBreakdownRow(
        "Overtricks",
        overtrickCalculation(deal, data.trickDelta, data.vulnerable),
        data.overtrickPoints,
        data.overtrickPoints > 0 ? deal.declaringTeam : "-",
        overtrickNote(deal, data.trickDelta, data.vulnerable)
      ));
      if (data.insultBonus > 0) {
        rows.push(makeBreakdownRow(
          "Doubled bonus",
          deal.doubleStatus,
          data.insultBonus,
          deal.declaringTeam,
          "A made doubled contract scores a 50 bonus; a made redoubled contract scores a 100 bonus."
        ));
      }
      rows.push(makeBreakdownRow(
        "Game progress",
        data.preBelowLine + " + " + data.contractPoints + " = " + (data.preBelowLine + data.contractPoints),
        0,
        "-",
        data.gameCompleted
          ? "At least 100 below-line points wins a Rubber game. Rubber has no separate game bonus."
          : "Below-line contract points carry toward the current game until either side reaches 100."
      ));
    } else {
      rows.push(makeBreakdownRow(
        "Contract points",
        "Failed contract",
        0,
        "-",
        "Declarer scores no contract points when the contract goes down."
      ));
      rows.push(makeBreakdownRow(
        "Undertrick penalty",
        undertrickCalculation(deal, Math.abs(data.trickDelta), data.vulnerable),
        data.penaltyPoints,
        data.defender,
        undertrickNote(deal, data.vulnerable)
      ));
    }

    rows.push(makeBreakdownRow(
      "Slam bonus",
      deal.level >= 6 ? "Level " + deal.level + ", " + (data.vulnerable ? "vulnerable" : "not vulnerable") : "Not a slam",
      data.slamBonus,
      data.slamBonus > 0 ? deal.declaringTeam : "-",
      "Slam bonus applies only to small slam at level 6 or grand slam at level 7."
    ));
    if (data.honorsPoints > 0) {
      rows.push(makeBreakdownRow(
        "Honors",
        deal.honorsType,
        data.honorsPoints,
        deal.honorsTeam,
        "Honors are optional Rubber-style points credited to the side that held them."
      ));
    }
    if (data.rubberBonus > 0) {
      rows.push(makeBreakdownRow(
        "Rubber bonus",
        data.fastRubber ? "2 games to 0" : "2 games to 1",
        data.rubberBonus,
        deal.declaringTeam,
        "Rubber bonus is 700 for a two-game win to zero, or 500 when opponents won one game."
      ));
    }
    rows.push(makeBreakdownRow(
      "Deal total",
      sumCalculation([data.contractPoints, data.overtrickPoints, data.penaltyPoints, data.insultBonus, data.slamBonus, data.honorsPoints, data.rubberBonus]),
      data.contractPoints + data.overtrickPoints + data.penaltyPoints + data.insultBonus + data.slamBonus + data.honorsPoints + data.rubberBonus,
      data.scoreSide,
      "This is the total point impact from the scored components for this deal."
    ));

    return rows;
  }

  function buildChicagoBreakdownRows(data) {
    var rows = [];
    var deal = data.deal;
    var resultCalculation = deal.tricksTaken + " taken - " + data.requiredTricks + " required = " + data.trickDelta;

    // Chicago explanations include part-score carryover because it can decide game bonus.
    rows.push(makeBreakdownRow(
      "Carryover before deal",
      "NS " + data.partscoreBefore.NS + " / EW " + data.partscoreBefore.EW,
      0,
      "-",
      "Chicago part-scores carry only within the current four-deal set."
    ));
    rows.push(makeBreakdownRow(
      "Contract result",
      resultCalculation,
      0,
      "-",
      data.made ? "The contract was made. Positive values here are overtricks." : "The contract failed. Negative values here are undertricks."
    ));

    if (data.made) {
      rows.push(makeBreakdownRow(
        "Contract points",
        contractCalculation(deal.level, deal.strain, deal.doubleStatus),
        data.contractPoints,
        data.declarerSide,
        contractNote(deal, "Chicago") + " Contract points count in the deal score and toward game."
      ));
      rows.push(makeBreakdownRow(
        "Overtricks",
        overtrickCalculation(deal, data.trickDelta, data.vulnerable),
        data.overtrickPoints,
        data.overtrickPoints > 0 ? data.declarerSide : "-",
        overtrickNote(deal, data.trickDelta, data.vulnerable)
      ));
      if (data.insultBonus > 0) {
        rows.push(makeBreakdownRow(
          "Doubled bonus",
          deal.doubleStatus,
          data.insultBonus,
          data.declarerSide,
          "A made doubled contract scores a 50 bonus; a made redoubled contract scores a 100 bonus."
        ));
      }
      rows.push(makeBreakdownRow(
        "Game check",
        data.partscoreBefore[data.declarerSide] + " carryover + " + data.contractPoints + " contract = " + (data.partscoreBefore[data.declarerSide] + data.contractPoints),
        0,
        "-",
        data.gameCompleted
          ? "At least 100 contract plus carryover points completes game and resets both partscores."
          : "This is below 100, so the declaring side keeps the part-score carryover."
      ));
      rows.push(makeBreakdownRow(
        "Game bonus",
        data.gameCompleted ? (data.vulnerable ? "Vulnerable game" : "Not vulnerable game") : "No game yet",
        data.gameBonus,
        data.gameBonus > 0 ? data.declarerSide : "-",
        data.gameCompleted
          ? "Chicago game bonus is 500 when vulnerable and 300 when not vulnerable."
          : "Game bonus applies only when contract points plus carryover reach 100."
      ));
      if (data.partscoreBonus > 0) {
        rows.push(makeBreakdownRow(
          "Final part-score bonus",
          "Deal 4 part-score",
          data.partscoreBonus,
          data.declarerSide,
          "On deal 4, a made part-score that does not complete game receives 100."
        ));
      }
    } else {
      rows.push(makeBreakdownRow(
        "Contract points",
        "Failed contract",
        0,
        "-",
        "Declarer scores no contract points when the contract goes down."
      ));
      rows.push(makeBreakdownRow(
        "Undertrick penalty",
        undertrickCalculation(deal, Math.abs(data.trickDelta), data.vulnerable),
        data.penaltyPoints,
        data.defendingSide,
        undertrickNote(deal, data.vulnerable)
      ));
    }

    rows.push(makeBreakdownRow(
      "Carryover after deal",
      "NS " + data.partscoreAfter.NS + " / EW " + data.partscoreAfter.EW,
      0,
      "-",
      data.setCompleted ? "The set is complete after deal 4, so no part-score carries to the next set." : "These partscores remain available for later deals in this set."
    ));
    rows.push(makeBreakdownRow(
      "Slam bonus",
      deal.level >= 6 ? "Level " + deal.level + ", " + (data.vulnerable ? "vulnerable" : "not vulnerable") : "Not a slam",
      data.slamBonus,
      data.slamBonus > 0 ? data.declarerSide : "-",
      "Slam bonus applies only to small slam at level 6 or grand slam at level 7."
    ));
    if (data.honorsPoints > 0) {
      rows.push(makeBreakdownRow(
        "Honors",
        deal.honorsType,
        data.honorsPoints,
        deal.honorsTeam,
        "Honors are optional Rubber-style points credited to the side that held them."
      ));
    }
    rows.push(makeBreakdownRow(
      "Deal total",
      sumCalculation([data.contractPoints, data.overtrickPoints, data.penaltyPoints, data.insultBonus, data.gameBonus, data.partscoreBonus, data.slamBonus, data.honorsPoints]),
      data.scoreForNS + data.scoreForEW,
      data.scoreForNS > 0 ? "NS" : data.scoreForEW > 0 ? "EW" : "-",
      "This is the total point impact from the scored components for this deal."
    ));

    return rows;
  }

  function normalizeDirection(value) {
    var raw = String(value || "").trim();
    var directionMap = {
      N: "N",
      North: "N",
      E: "E",
      East: "E",
      S: "S",
      South: "S",
      W: "W",
      West: "W",
    };
    return directionMap[raw] || "";
  }

  function directionToSide(direction) {
    return DIRECTION_TO_SIDE[normalizeDirection(direction)] || "";
  }

  function otherChicagoSide(side) {
    return side === "NS" ? "EW" : "NS";
  }

  function normalizeChicagoSide(value) {
    var raw = String(value || "None").trim();
    var sideMap = {
      None: "None",
      NS: "NS",
      "N-S": "NS",
      "North-South": "NS",
      EW: "EW",
      "E-W": "EW",
      "East-West": "EW",
    };
    return sideMap[raw] || raw;
  }

  function createInitialChicagoSetState(setNumber) {
    return {
      setNumber: Number(setNumber) || 1,
      completed: false,
      winner: "",
      currentPartscore: { NS: 0, EW: 0 },
      total: { NS: 0, EW: 0 },
      deals: [],
    };
  }

  function cloneChicagoSetState(state) {
    return JSON.parse(JSON.stringify(state || createInitialChicagoSetState()));
  }

  function getChicagoVulnerability(dealNumber, dealer) {
    var normalizedDealNumber = Number(dealNumber);
    if (!Number.isInteger(normalizedDealNumber) || normalizedDealNumber < 1 || normalizedDealNumber > 4) {
      throw new Error("Chicago Deal # must be an integer from 1 to 4.");
    }
    if (normalizedDealNumber === 1) {
      return "None";
    }
    if (normalizedDealNumber === 4) {
      return "Both";
    }
    return directionToSide(dealer);
  }

  function isChicagoSideVulnerable(vulnerability, side) {
    return vulnerability === "Both" || vulnerability === side;
  }

  function nextChicagoDealer(dealer) {
    var normalizedDealer = normalizeDirection(dealer) || "N";
    var index = CHICAGO_DIRECTIONS.indexOf(normalizedDealer);
    return CHICAGO_DIRECTIONS[(index + 1) % CHICAGO_DIRECTIONS.length];
  }

  function suggestNextChicagoDeal(deals) {
    var activeDeals = (deals || []).filter(function (deal) {
      return deal.reversed !== true && String(deal.reversed).toUpperCase() !== "TRUE";
    });
    if (activeDeals.length === 0) {
      return { setNumber: 1, dealNumber: 1, dealer: "N" };
    }

    // Suggestions are based on the latest entered row so manual overrides carry forward.
    var lastDeal = activeDeals[activeDeals.length - 1];
    var setNumber = Number(lastDeal.setNumber) || 1;
    var dealNumber = Number(lastDeal.dealNumber) || 1;
    var dealer = nextChicagoDealer(lastDeal.dealer);
    if (dealNumber >= 4) {
      return { setNumber: setNumber + 1, dealNumber: 1, dealer: dealer };
    }
    return { setNumber: setNumber, dealNumber: dealNumber + 1, dealer: dealer };
  }

  function normalizeChicagoInput(input) {
    return {
      setNumber: Number(input.setNumber),
      dealNumber: Number(input.dealNumber),
      dealer: normalizeDirection(input.dealer),
      declarer: normalizeDirection(input.declarer),
      level: Number(input.level),
      strain: String(input.strain || "").trim(),
      doubleStatus: String(input.doubleStatus || "Undoubled").trim(),
      tricksTaken: Number(input.tricksTaken),
      honorsTeam: normalizeChicagoSide(input.honorsTeam),
      honorsType: String(input.honorsType || "None").trim() || "None",
      notes: String(input.notes || "").trim(),
    };
  }

  function validateChicagoInput(input, options) {
    var errors = [];
    var normalized = normalizeChicagoInput(input || {});
    var honorsEnabled = !options || options.honorsEnabled !== false;

    // Validate the four-deal set fields before applying carryover state.
    if (!Number.isInteger(normalized.setNumber) || normalized.setNumber < 1) {
      errors.push("Set # must be a positive integer.");
    }
    if (!Number.isInteger(normalized.dealNumber) || normalized.dealNumber < 1 || normalized.dealNumber > 4) {
      errors.push("Chicago Deal # must be an integer from 1 to 4.");
    }
    if (CHICAGO_DIRECTIONS.indexOf(normalized.dealer) === -1) {
      errors.push("Dealer must be N, E, S, or W.");
    }
    if (CHICAGO_DIRECTIONS.indexOf(normalized.declarer) === -1) {
      errors.push("Declarer must be N, E, S, or W.");
    }
    if (!Number.isInteger(normalized.level) || normalized.level < 1 || normalized.level > 7) {
      errors.push("Contract Level must be an integer from 1 to 7.");
    }
    if (!STRAINS[normalized.strain]) {
      errors.push("Strain must be Clubs, Diamonds, Hearts, Spades, or No Trump.");
    }
    if (!DOUBLE_MULTIPLIERS[normalized.doubleStatus]) {
      errors.push("Double Status must be Undoubled, Doubled, or Redoubled.");
    }
    if (!Number.isInteger(normalized.tricksTaken) || normalized.tricksTaken < 0 || normalized.tricksTaken > 13) {
      errors.push("Tricks Taken must be an integer from 0 to 13.");
    }

    // Chicago honors follow rubber-style honors but are credited to NS or EW.
    if (!honorsEnabled && normalized.honorsType !== "None") {
      errors.push("Honors are disabled in Config.");
    }
    if (normalized.honorsType !== "None" && CHICAGO_SIDES.indexOf(normalized.honorsTeam) === -1) {
      errors.push("Honors Team must be NS or EW when Honors Type is not None.");
    }
    if (normalized.honorsType === "None" && normalized.honorsTeam !== "None") {
      errors.push("Honors Team must be None when Honors Type is None.");
    }
    if (!HONOR_SCORES.hasOwnProperty(normalized.honorsType)) {
      errors.push("Honors Type is not supported.");
    }
    if (normalized.honorsType === "Four Aces at No Trump" && normalized.strain !== "No Trump") {
      errors.push("Four Aces at No Trump can only be scored for a No Trump contract.");
    }
    if ((normalized.honorsType === "Four Trump Honors" || normalized.honorsType === "Five Trump Honors") && normalized.strain === "No Trump") {
      errors.push("Trump honors can only be scored for suit contracts.");
    }

    return { valid: errors.length === 0, errors: errors, deal: normalized };
  }

  function scoreChicagoDeal(input, setState, options) {
    var workingState = cloneChicagoSetState(setState || createInitialChicagoSetState(input && input.setNumber));
    var validation = validateChicagoInput(input, options);
    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }
    if (workingState.completed) {
      throw new Error("Chicago set " + workingState.setNumber + " is already complete. Start or select another set.");
    }

    var deal = validation.deal;
    var declarerSide = directionToSide(deal.declarer);
    var defendingSide = otherChicagoSide(declarerSide);
    var vulnerability = getChicagoVulnerability(deal.dealNumber, deal.dealer);
    var vulnerable = isChicagoSideVulnerable(vulnerability, declarerSide);
    var requiredTricks = deal.level + 6;
    var trickDelta = deal.tricksTaken - requiredTricks;
    var made = trickDelta >= 0;
    var doubleMultiplier = DOUBLE_MULTIPLIERS[deal.doubleStatus];
    var baseContractPoints = contractTrickPoints(deal.level, deal.strain);
    var contractPoints = made ? baseContractPoints * doubleMultiplier : 0;
    var overtrickPoints = 0;
    var penaltyPoints = 0;
    var insultBonus = 0;
    var gameBonus = 0;
    var partscoreBonus = 0;
    var slamBonus = 0;
    var honorsPoints = scoreHonors(deal, !options || options.honorsEnabled !== false);
    var gameCompleted = false;
    var scoreForNS = 0;
    var scoreForEW = 0;
    var partscoreBefore = {
      NS: workingState.currentPartscore.NS,
      EW: workingState.currentPartscore.EW,
    };

    // Chicago carries part-scores within a set, but awards game bonuses deal-by-deal.
    if (made) {
      if (trickDelta > 0) {
        overtrickPoints = deal.doubleStatus === "Undoubled"
          ? scoreUndoubledOvertricks(deal.strain, trickDelta)
          : scoreDoubledOvertricks(deal.doubleStatus, vulnerable, trickDelta);
      }
      insultBonus = deal.doubleStatus === "Doubled" ? 50 : deal.doubleStatus === "Redoubled" ? 100 : 0;
      slamBonus = scoreSlam(deal.level, vulnerable);

      if ((workingState.currentPartscore[declarerSide] || 0) + contractPoints >= 100) {
        gameCompleted = true;
        gameBonus = vulnerable ? 500 : 300;
        workingState.currentPartscore.NS = 0;
        workingState.currentPartscore.EW = 0;
      } else {
        workingState.currentPartscore[declarerSide] += contractPoints;
        if (deal.dealNumber === 4 && contractPoints > 0) {
          partscoreBonus = 100;
        }
      }

      var madePoints = contractPoints + overtrickPoints + insultBonus + gameBonus + partscoreBonus + slamBonus;
      workingState.total[declarerSide] += madePoints;
      if (declarerSide === "NS") {
        scoreForNS += madePoints;
      } else {
        scoreForEW += madePoints;
      }
    } else {
      penaltyPoints = scoreUndertricks(deal.doubleStatus, vulnerable, Math.abs(trickDelta));
      workingState.total[defendingSide] += penaltyPoints;
      if (defendingSide === "NS") {
        scoreForNS += penaltyPoints;
      } else {
        scoreForEW += penaltyPoints;
      }
    }

    // Honors are independent points for the side that held the honors.
    if (honorsPoints > 0) {
      workingState.total[deal.honorsTeam] += honorsPoints;
      if (deal.honorsTeam === "NS") {
        scoreForNS += honorsPoints;
      } else {
        scoreForEW += honorsPoints;
      }
    }

    if (deal.dealNumber === 4) {
      workingState.completed = true;
      workingState.winner = workingState.total.NS > workingState.total.EW
        ? "NS"
        : workingState.total.EW > workingState.total.NS
          ? "EW"
          : "Tie";
    }

    var breakdownRows = buildChicagoBreakdownRows({
      deal: deal,
      declarerSide: declarerSide,
      defendingSide: defendingSide,
      vulnerability: vulnerability,
      vulnerable: vulnerable,
      requiredTricks: requiredTricks,
      trickDelta: trickDelta,
      made: made,
      contractPoints: contractPoints,
      overtrickPoints: overtrickPoints,
      penaltyPoints: penaltyPoints,
      insultBonus: insultBonus,
      gameBonus: gameBonus,
      partscoreBonus: partscoreBonus,
      slamBonus: slamBonus,
      honorsPoints: honorsPoints,
      gameCompleted: gameCompleted,
      setCompleted: workingState.completed,
      partscoreBefore: partscoreBefore,
      partscoreAfter: {
        NS: workingState.currentPartscore.NS,
        EW: workingState.currentPartscore.EW,
      },
      scoreForNS: scoreForNS,
      scoreForEW: scoreForEW,
    });

    var dealScore = {
      setNumber: deal.setNumber,
      dealNumber: deal.dealNumber,
      dealer: deal.dealer,
      declarer: deal.declarer,
      declaringSide: declarerSide,
      defendingSide: defendingSide,
      vulnerability: vulnerability,
      vulnerable: vulnerable,
      level: deal.level,
      strain: deal.strain,
      doubleStatus: deal.doubleStatus,
      tricksTaken: deal.tricksTaken,
      requiredTricks: requiredTricks,
      made: made,
      overUnderTricks: trickDelta,
      contractPoints: contractPoints,
      overtricks: overtrickPoints,
      penalty: penaltyPoints,
      insult: insultBonus,
      gameBonus: gameBonus,
      partscoreBonus: partscoreBonus,
      slam: slamBonus,
      honorsTeam: deal.honorsTeam,
      honorsType: deal.honorsType,
      honors: honorsPoints,
      gameCompleted: gameCompleted,
      setCompleted: workingState.completed,
      winner: workingState.winner,
      scoreForNS: scoreForNS,
      scoreForEW: scoreForEW,
      currentPartscoreNS: workingState.currentPartscore.NS,
      currentPartscoreEW: workingState.currentPartscore.EW,
      totalNS: workingState.total.NS,
      totalEW: workingState.total.EW,
      notes: deal.notes,
      breakdownRows: breakdownRows,
    };

    workingState.deals.push(dealScore);
    return { dealScore: dealScore, state: workingState };
  }

  function replayChicagoDeals(deals, options) {
    var activeDeals = (deals || []).filter(function (deal) {
      return deal.reversed !== true && String(deal.reversed).toUpperCase() !== "TRUE";
    }).slice().sort(function (a, b) {
      return (Number(a.setNumber) - Number(b.setNumber)) || (Number(a.dealNumber) - Number(b.dealNumber));
    });
    var setStates = {};
    var allDeals = [];

    // Rebuild each Chicago set independently because carryover never crosses set boundaries.
    activeDeals.forEach(function (deal) {
      var setNumber = Number(deal.setNumber) || 1;
      var key = String(setNumber);
      var result = scoreChicagoDeal(deal, setStates[key] || createInitialChicagoSetState(setNumber), options);
      setStates[key] = result.state;
      allDeals.push(result.dealScore);
    });

    return { sets: setStates, deals: allDeals };
  }

  function summarizeChicagoState(state) {
    var sets = state && state.sets ? state.sets : {};
    var setNumbers = Object.keys(sets).map(Number).sort(function (a, b) { return a - b; });
    var totalNS = 0;
    var totalEW = 0;
    var setSummaries = setNumbers.map(function (setNumber) {
      var setState = sets[String(setNumber)];
      totalNS += Number(setState.total.NS || 0);
      totalEW += Number(setState.total.EW || 0);
      return {
        setNumber: setNumber,
        completed: setState.completed,
        winner: setState.winner,
        dealCount: setState.deals.length,
        partscoreNS: setState.currentPartscore.NS,
        partscoreEW: setState.currentPartscore.EW,
        totalNS: setState.total.NS,
        totalEW: setState.total.EW,
      };
    });
    var currentSet = setNumbers.length > 0 ? sets[String(setNumbers[setNumbers.length - 1])] : createInitialChicagoSetState(1);

    return {
      setCount: setNumbers.length,
      completedSetCount: setSummaries.filter(function (setSummary) { return setSummary.completed; }).length,
      resultCount: state && state.deals ? state.deals.length : 0,
      totalNS: totalNS,
      totalEW: totalEW,
      currentSetNumber: currentSet.setNumber,
      currentSetCompleted: currentSet.completed,
      currentSetWinner: currentSet.winner,
      currentSetPartscoreNS: currentSet.currentPartscore.NS,
      currentSetPartscoreEW: currentSet.currentPartscore.EW,
      currentSetTotalNS: currentSet.total.NS,
      currentSetTotalEW: currentSet.total.EW,
      recentDeals: state && state.deals ? state.deals.slice(-8) : [],
      setSummaries: setSummaries,
    };
  }

  function scoreDeal(input, state, options) {
    var workingState = cloneState(state);
    var validation = validateDealInput(input, options);
    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }
    if (workingState.completed) {
      throw new Error("Current rubber is complete. Start a new rubber before submitting another deal.");
    }

    var deal = validation.deal;
    var defender = otherSide(deal.declaringTeam);
    var vulnerable = isVulnerable(workingState, deal.declaringTeam);
    var requiredTricks = deal.level + 6;
    var trickDelta = deal.tricksTaken - requiredTricks;
    var made = trickDelta >= 0;
    var doubleMultiplier = DOUBLE_MULTIPLIERS[deal.doubleStatus];
    var baseContractPoints = contractTrickPoints(deal.level, deal.strain);
    var contractPoints = made ? baseContractPoints * doubleMultiplier : 0;
    var overtrickPoints = 0;
    var penaltyPoints = 0;
    var insultBonus = 0;
    var slamBonus = 0;
    var honorsPoints = scoreHonors(deal, !options || options.honorsEnabled !== false);
    var rubberBonus = 0;
    var gameCompleted = false;
    var rubberCompleted = false;
    var scoreSide = made ? deal.declaringTeam : defender;
    var preBelowLine = workingState.currentBelowLine[deal.declaringTeam];
    var fastRubber = false;

    // Apply made-contract scoring to the declarer and penalties to defenders.
    if (made) {
      if (trickDelta > 0) {
        overtrickPoints = deal.doubleStatus === "Undoubled"
          ? scoreUndoubledOvertricks(deal.strain, trickDelta)
          : scoreDoubledOvertricks(deal.doubleStatus, vulnerable, trickDelta);
      }
      insultBonus = deal.doubleStatus === "Doubled" ? 50 : deal.doubleStatus === "Redoubled" ? 100 : 0;
      slamBonus = scoreSlam(deal.level, vulnerable);

      workingState.currentBelowLine[deal.declaringTeam] += contractPoints;
      workingState.totalBelowLine[deal.declaringTeam] += contractPoints;
      workingState.aboveLine[deal.declaringTeam] += overtrickPoints + insultBonus + slamBonus;

      if (workingState.currentBelowLine[deal.declaringTeam] >= 100) {
        gameCompleted = true;
        workingState.gamesWon[deal.declaringTeam] += 1;
        workingState.currentBelowLine["Team A"] = 0;
        workingState.currentBelowLine["Team B"] = 0;
      }

      if (workingState.gamesWon[deal.declaringTeam] >= 2) {
        rubberCompleted = true;
        fastRubber = workingState.gamesWon[defender] === 0;
        rubberBonus = fastRubber ? 700 : 500;
        workingState.aboveLine[deal.declaringTeam] += rubberBonus;
        workingState.completed = true;
        workingState.winner = deal.declaringTeam;
      }
    } else {
      penaltyPoints = scoreUndertricks(deal.doubleStatus, vulnerable, Math.abs(trickDelta));
      workingState.aboveLine[defender] += penaltyPoints;
    }

    // Honors score independently above the line for the side that held them.
    if (honorsPoints > 0) {
      workingState.aboveLine[deal.honorsTeam] += honorsPoints;
    }

    var breakdownRows = buildRubberBreakdownRows({
      deal: deal,
      defender: defender,
      vulnerable: vulnerable,
      requiredTricks: requiredTricks,
      trickDelta: trickDelta,
      made: made,
      contractPoints: contractPoints,
      overtrickPoints: overtrickPoints,
      penaltyPoints: penaltyPoints,
      insultBonus: insultBonus,
      slamBonus: slamBonus,
      honorsPoints: honorsPoints,
      rubberBonus: rubberBonus,
      gameCompleted: gameCompleted,
      rubberCompleted: rubberCompleted,
      fastRubber: fastRubber,
      scoreSide: scoreSide,
      preBelowLine: preBelowLine,
    });

    var dealScore = {
      rubberId: workingState.rubberId,
      dealNumber: workingState.nextDealNumber,
      declaringTeam: deal.declaringTeam,
      defendingTeam: defender,
      level: deal.level,
      strain: deal.strain,
      doubleStatus: deal.doubleStatus,
      tricksTaken: deal.tricksTaken,
      requiredTricks: requiredTricks,
      made: made,
      overUnderTricks: trickDelta,
      vulnerable: vulnerable,
      scoreSide: scoreSide,
      belowLine: contractPoints,
      overtricks: overtrickPoints,
      penalty: penaltyPoints,
      insult: insultBonus,
      slam: slamBonus,
      honorsTeam: deal.honorsTeam,
      honorsType: deal.honorsType,
      honors: honorsPoints,
      rubberBonus: rubberBonus,
      gameCompleted: gameCompleted,
      rubberCompleted: rubberCompleted,
      notes: deal.notes,
      totalForTeamA: workingState.totalBelowLine["Team A"] + workingState.aboveLine["Team A"],
      totalForTeamB: workingState.totalBelowLine["Team B"] + workingState.aboveLine["Team B"],
      breakdownRows: breakdownRows,
    };

    workingState.deals.push(dealScore);
    workingState.nextDealNumber += 1;

    return { dealScore: dealScore, state: workingState };
  }

  function replayDeals(deals, rubberId, options) {
    var state = createInitialState(rubberId);

    // Rebuild state from the ledger so displayed totals do not depend on stale cells.
    (deals || []).forEach(function (deal) {
      if (deal.reversed === true || String(deal.reversed).toUpperCase() === "TRUE") {
        return;
      }
      var result = scoreDeal(deal, state, options);
      state = result.state;
    });

    return state;
  }

  function summarizeState(state) {
    return {
      rubberId: state.rubberId,
      completed: state.completed,
      winner: state.winner,
      gamesWonTeamA: state.gamesWon["Team A"],
      gamesWonTeamB: state.gamesWon["Team B"],
      currentBelowTeamA: state.currentBelowLine["Team A"],
      currentBelowTeamB: state.currentBelowLine["Team B"],
      totalBelowTeamA: state.totalBelowLine["Team A"],
      totalBelowTeamB: state.totalBelowLine["Team B"],
      aboveTeamA: state.aboveLine["Team A"],
      aboveTeamB: state.aboveLine["Team B"],
      totalTeamA: state.totalBelowLine["Team A"] + state.aboveLine["Team A"],
      totalTeamB: state.totalBelowLine["Team B"] + state.aboveLine["Team B"],
      nextDealNumber: state.nextDealNumber,
    };
  }

  return {
    SIDES: SIDES,
    STRAINS: STRAINS,
    DOUBLE_MULTIPLIERS: DOUBLE_MULTIPLIERS,
    HONOR_SCORES: HONOR_SCORES,
    DIRECTION_TO_SIDE: DIRECTION_TO_SIDE,
    CHICAGO_DIRECTIONS: CHICAGO_DIRECTIONS,
    CHICAGO_SIDES: CHICAGO_SIDES,
    createInitialState: createInitialState,
    createInitialChicagoSetState: createInitialChicagoSetState,
    validateDealInput: validateDealInput,
    validateChicagoInput: validateChicagoInput,
    scoreDeal: scoreDeal,
    scoreRubberDeal: scoreDeal,
    scoreChicagoDeal: scoreChicagoDeal,
    replayDeals: replayDeals,
    replayRubberDeals: replayDeals,
    replayChicagoDeals: replayChicagoDeals,
    summarizeState: summarizeState,
    summarizeChicagoState: summarizeChicagoState,
    otherSide: otherSide,
    isVulnerable: isVulnerable,
    getChicagoVulnerability: getChicagoVulnerability,
    suggestNextChicagoDeal: suggestNextChicagoDeal,
  };
})();
