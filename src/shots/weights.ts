/**
 * Every number that decides which shot is "easiest" lives here.
 *
 * Each candidate shot gets a cost in difficulty points, and the lowest total
 * wins. One point is roughly "noticeably harder". A small edge in pot
 * difficulty therefore cannot beat a much simpler cue ball route.
 */
export const WEIGHTS = {
  pot: {
    /** Aim error, in degrees, that an easy shot forgives. Harder than this starts to cost points. */
    easyToleranceDegrees: 0.7,
    /** Points for each halving of the aim error the shot forgives. */
    perHalving: 1.1,
    /** Cuts thinner than this get extra points on top. */
    thinCutDegrees: 45,
    perTenDegreesThinner: 0.9,
    /** Nothing thinner than this is suggested as a pot. */
    maximumCutDegrees: 75,
  },
  /** How much the next ball matters compared with this one. */
  position: {
    nextPot: 0.8,
    /** Used in place of a pot cost when the next ball has no pot at all. */
    noNextPot: 9,
    cueBallNearRail: 1,
    /** Stopping in a pocket's mouth risks a scratch and cramps the next shot. */
    cueBallInJaws: 4,
    /** A dead straight next shot makes it hard to move on to the ball after. */
    nextShotTooStraight: 0.4,
  },
  cueBall: {
    perRail: 0.6,
    perMetreTravelled: 0.25,
    /** For each other ball the cue ball bumps into on the way. */
    perBallDisturbed: 5,
    /** Clipping a pocket's edge is a near scratch, and the bounce cannot be relied on. */
    perJawHit: 5,
  },
  /** Points for power 1 to 10. Very soft shots roll off line, hard ones are hard to control. */
  power: [1.5, 0.5, 0.1, 0, 0.3, 0.9, 2.1, 3.6, 6, 10],
  spin: {
    /** Side spin throws the object ball and pushes the cue ball off line, and more so the further out you hit. */
    perTipOfSide: 0.8,
    perTipOfSideSquared: 0.4,
    perTipHigh: 0.15,
    perTipLow: 0.25,
    /** Draw wears off with distance, so long draw shots are harder. Per tip, per metre. */
    perTipLowPerMetre: 0.3,
    /** Three tips is close to the edge of the ball, where a miscue is likely. */
    atTheLimit: 0.6,
  },
  /** Found by replaying a shot with small errors. Multiplied by the share that go wrong. */
  errors: {
    scratch: 14,
    missedPot: 4,
    lostPosition: 2,
  },
  /**
   * The plan for the next two balls only decides between shots within this many
   * points of the easiest one, so it can never argue for a clearly harder shot.
   */
  lookAhead: { similarShots: 0.6, second: 0.35, third: 0.15 },
  kick: {
    /** Points for each halving of the hit window below this many degrees. */
    easyWindowDegrees: 3,
    perHalving: 1.5,
    missedHit: 10,
    scratch: 8,
  },
} as const

export function powerCost(power: number): number {
  const table = WEIGHTS.power
  const low = Math.min(table.length, Math.max(1, Math.floor(power)))
  const high = Math.min(table.length, low + 1)
  const a = table[low - 1] ?? 0
  const b = table[high - 1] ?? a
  return a + (b - a) * (power - low)
}
