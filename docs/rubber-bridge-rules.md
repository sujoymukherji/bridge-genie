# Bridge Scoring Rules Captured

This document records the Rubber Bridge and Duplicate Bridge contract scoring rules used by Bridge Score Genie. It is intentionally short and implementation-oriented.

## Contract Trick Values

| Strain | First Odd Trick | Later Odd Tricks |
| --- | ---: | ---: |
| Clubs | 20 | 20 |
| Diamonds | 20 | 20 |
| Hearts | 30 | 30 |
| Spades | 30 | 30 |
| No Trump | 40 | 30 |

Doubled contracts multiply contract trick points by `2`; redoubled contracts multiply them by `4`.

In Rubber Bridge, made contract trick points go below the line. In Duplicate Bridge, made contract trick points are part of the single raw board score.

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

## Duplicate Contract Scoring

Duplicate scoring is stateless by board. The implementation calculates raw contract score only; it does not yet apply matchpoints or IMPs.

- Vulnerability comes from the board number when `Auto` is selected, or from the manually selected value `None`, `NS`, `EW`, or `Both`.
- No honors are scored.
- No below-line games, accumulated partials, or rubber bonuses are scored.
- A made contract receives contract points, overtricks, insult bonus if doubled/redoubled, slam bonus if applicable, and either partscore or game bonus.
- A defeated contract scores penalty points for the defending side.

| Made Contract Bonus | Not Vulnerable | Vulnerable |
| --- | ---: | ---: |
| Partscore | 50 | 50 |
| Game | 300 | 500 |

Game bonus applies when made contract points are at least 100 after doubling or redoubling.

Duplicate result rows store both `Score NS` and `Score EW`. A positive `Score NS` means North-South scored on the board; a negative `Score NS` means East-West scored.

## Rule References

- https://en.wikipedia.org/wiki/Bridge_scoring
- https://en.wikipedia.org/wiki/Rubber_bridge
- https://en.wikipedia.org/wiki/Duplicate_bridge
