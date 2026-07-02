# Bridge Scoring Rules Captured

This document records the Rubber Bridge and Chicago Bridge scoring rules used by Bridge Score Genie. It is intentionally short and implementation-oriented.

## Contract Trick Values

| Strain | First Odd Trick | Later Odd Tricks |
| --- | ---: | ---: |
| Clubs | 20 | 20 |
| Diamonds | 20 | 20 |
| Hearts | 30 | 30 |
| Spades | 30 | 30 |
| No Trump | 40 | 30 |

Doubled contracts multiply contract trick points by `2`; redoubled contracts multiply them by `4`.

In Rubber Bridge, made contract trick points go below the line. In Chicago, contract points count toward game within the current four-deal set and may carry as part-scores until a game is completed or the set ends.

## Game And Rubber

- A game is won when a side reaches at least 100 below-line contract points in the current game.
- After a game is won, both sides' current-game below-line partials reset.
- A side becomes vulnerable after winning one game in the current rubber.
- The rubber ends when a side wins two games.
- Rubber bonus is 700 if the losing side won no games.
- Rubber bonus is 500 if the losing side won one game.

## Overtricks

| Status | Not Vulnerable | Vulnerable |
| --- | ---: | ---: |
| Undoubled | Contract strain value | Contract strain value |
| Doubled | 100 each | 200 each |
| Redoubled | 200 each | 400 each |

No Trump undoubled overtricks score 30 each.

## Undertricks

| Status | Not Vulnerable | Vulnerable |
| --- | ---: | ---: |
| Undoubled | 50 each | 100 each |
| Doubled | 100 first, 200 second/third, 300 later | 200 first, 300 later |
| Redoubled | Double doubled penalty | Double doubled penalty |

Penalty points go above the line for the defending side.

## Premiums

| Premium | Not Vulnerable | Vulnerable |
| --- | ---: | ---: |
| Small slam | 500 | 750 |
| Grand slam | 1000 | 1500 |
| Doubled insult | 50 | 50 |
| Redoubled insult | 100 | 100 |

Slam premiums apply only when the slam was bid and made.

## Honors

Honors are controlled by the `Config` sheet. The MVP default is `ON`.

| Honor Type | Score |
| --- | ---: |
| Four trump honors in one hand | 100 |
| Five trump honors in one hand | 150 |
| Four aces in one hand at No Trump | 150 |

Honors score above the line for the side that held the honors.

## Chicago Scoring

Chicago scoring is stateful within each four-deal set. The implementation does not apply matchpoints or IMPs.

- A set has four counted deals.
- Deal 1: neither side vulnerable.
- Deals 2 and 3: only the dealer's side vulnerable.
- Deal 4: both sides vulnerable.
- Pass-out redeals are not entered as counted deals.
- Contract points can carry as part-scores within the set.
- A later made contract can combine with a carried part-score to complete game.
- When game is completed, both sides' carried part-scores reset.
- A made final-deal part-score that does not complete game receives a 100 bonus.
- Part-scores on deals 1 through 3 do not receive a part-score bonus by themselves.
- Honors are supported when Honor Mode is `ON`.
- No rubber bonus is scored.

| Chicago Bonus | Not Vulnerable | Vulnerable |
| --- | ---: | ---: |
| Game completed | 300 | 500 |
| Final-deal uncompleted part-score | 100 | 100 |

Game bonus applies when current made contract points plus the side's carried part-score reach at least 100. The game bonus uses the declarer's vulnerability on the deal where game is completed.

Chicago deal rows store positive points for `Score NS` and `Score EW`. The set winner is the higher total after deal 4.

## Rule References

- https://en.wikipedia.org/wiki/Bridge_scoring
- https://en.wikipedia.org/wiki/Rubber_bridge
- https://en.wikipedia.org/wiki/Chicago_(bridge_card_game)
