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

  var DUPLICATE_SEATS = {
    N: "NS",
    S: "NS",
    E: "EW",
    W: "EW",
    North: "NS",
    South: "NS",
    East: "EW",
    West: "EW",
  };

  var VULNERABILITY_VALUES = ["Auto", "None", "NS", "EW", "Both"];

  var BOARD_VULNERABILITY_CYCLE = [
    "None",
    "NS",
    "EW",
    "Both",
    "NS",
    "EW",
    "Both",
    "None",
    "EW",
    "Both",
    "None",
    "NS",
    "Both",
    "None",
    "NS",
    "EW",
  ];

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

  function normalizeDuplicateInput(input) {
    return {
      boardNumber: Number(input.boardNumber),
      declarer: String(input.declarer || "").trim(),
      vulnerability: String(input.vulnerability || "Auto").trim(),
      level: Number(input.level),
      strain: String(input.strain || "").trim(),
      doubleStatus: String(input.doubleStatus || "Undoubled").trim(),
      tricksTaken: Number(input.tricksTaken),
      notes: String(input.notes || "").trim(),
    };
  }

  function getBoardVulnerability(boardNumber) {
    if (!Number.isInteger(boardNumber) || boardNumber < 1) {
      throw new Error("Board # must be a positive integer to auto-resolve vulnerability.");
    }
    return BOARD_VULNERABILITY_CYCLE[(boardNumber - 1) % BOARD_VULNERABILITY_CYCLE.length];
  }

  function resolveDuplicateVulnerability(vulnerability, boardNumber) {
    return vulnerability === "Auto" ? getBoardVulnerability(boardNumber) : vulnerability;
  }

  function isDuplicateSideVulnerable(vulnerability, side) {
    return vulnerability === "Both" || vulnerability === side;
  }

  function validateDuplicateInput(input) {
    var errors = [];
    var normalized = normalizeDuplicateInput(input || {});

    // Validate board-level inputs independently because duplicate scoring is stateless.
    if (!Number.isInteger(normalized.boardNumber) || normalized.boardNumber < 1) {
      errors.push("Board # must be a positive integer.");
    }
    if (!DUPLICATE_SEATS[normalized.declarer]) {
      errors.push("Declarer must be N, E, S, W, North, East, South, or West.");
    }
    if (VULNERABILITY_VALUES.indexOf(normalized.vulnerability) === -1) {
      errors.push("Vulnerability must be Auto, None, NS, EW, or Both.");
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

    return { valid: errors.length === 0, errors: errors, deal: normalized };
  }

  function scoreDuplicateDeal(input) {
    var validation = validateDuplicateInput(input);
    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    var deal = validation.deal;
    var declarerSide = DUPLICATE_SEATS[deal.declarer];
    var defendingSide = declarerSide === "NS" ? "EW" : "NS";
    var resolvedVulnerability = resolveDuplicateVulnerability(deal.vulnerability, deal.boardNumber);
    var vulnerable = isDuplicateSideVulnerable(resolvedVulnerability, declarerSide);
    var requiredTricks = deal.level + 6;
    var trickDelta = deal.tricksTaken - requiredTricks;
    var made = trickDelta >= 0;
    var doubleMultiplier = DOUBLE_MULTIPLIERS[deal.doubleStatus];
    var baseContractPoints = contractTrickPoints(deal.level, deal.strain);
    var contractPoints = made ? baseContractPoints * doubleMultiplier : 0;
    var overtrickPoints = 0;
    var penaltyPoints = 0;
    var insultBonus = 0;
    var gameOrPartscoreBonus = 0;
    var slamBonus = 0;
    var rawScoreForDeclarer = 0;

    // Duplicate scoring is a single-board total from the declarer's perspective.
    if (made) {
      if (trickDelta > 0) {
        overtrickPoints = deal.doubleStatus === "Undoubled"
          ? scoreUndoubledOvertricks(deal.strain, trickDelta)
          : scoreDoubledOvertricks(deal.doubleStatus, vulnerable, trickDelta);
      }
      insultBonus = deal.doubleStatus === "Doubled" ? 50 : deal.doubleStatus === "Redoubled" ? 100 : 0;
      gameOrPartscoreBonus = contractPoints >= 100 ? (vulnerable ? 500 : 300) : 50;
      slamBonus = scoreSlam(deal.level, vulnerable);
      rawScoreForDeclarer = contractPoints + overtrickPoints + insultBonus + gameOrPartscoreBonus + slamBonus;
    } else {
      penaltyPoints = scoreUndertricks(deal.doubleStatus, vulnerable, Math.abs(trickDelta));
      rawScoreForDeclarer = -penaltyPoints;
    }

    var scoreForNS = declarerSide === "NS" ? rawScoreForDeclarer : -rawScoreForDeclarer;
    var scoreForEW = -scoreForNS;

    return {
      boardNumber: deal.boardNumber,
      declarer: deal.declarer,
      declaringSide: declarerSide,
      defendingSide: defendingSide,
      vulnerability: resolvedVulnerability,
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
      gameOrPartscoreBonus: gameOrPartscoreBonus,
      slam: slamBonus,
      rawScoreForDeclarer: rawScoreForDeclarer,
      scoreForNS: scoreForNS,
      scoreForEW: scoreForEW,
      notes: deal.notes,
    };
  }

  function summarizeDuplicateResults(results) {
    var activeResults = (results || []).filter(function (result) {
      return result.reversed !== true && String(result.reversed).toUpperCase() !== "TRUE";
    });
    var totalNS = 0;
    var totalEW = 0;
    var boards = {};

    // Summarize raw contract results without applying matchpoint or IMP comparison.
    activeResults.forEach(function (result) {
      totalNS += Number(result.scoreForNS || 0);
      totalEW += Number(result.scoreForEW || 0);
      boards[result.boardNumber] = true;
    });

    return {
      resultCount: activeResults.length,
      boardCount: Object.keys(boards).length,
      totalNS: totalNS,
      totalEW: totalEW,
      recentResults: activeResults.slice(-8),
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
        rubberBonus = workingState.gamesWon[defender] === 0 ? 700 : 500;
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
    DUPLICATE_SEATS: DUPLICATE_SEATS,
    VULNERABILITY_VALUES: VULNERABILITY_VALUES,
    createInitialState: createInitialState,
    validateDealInput: validateDealInput,
    validateDuplicateInput: validateDuplicateInput,
    scoreDeal: scoreDeal,
    scoreRubberDeal: scoreDeal,
    scoreDuplicateDeal: scoreDuplicateDeal,
    replayDeals: replayDeals,
    replayRubberDeals: replayDeals,
    summarizeState: summarizeState,
    summarizeDuplicateResults: summarizeDuplicateResults,
    otherSide: otherSide,
    isVulnerable: isVulnerable,
    getBoardVulnerability: getBoardVulnerability,
  };
})();
