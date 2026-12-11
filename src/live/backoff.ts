const DELAYS = [1_000, 2_000, 5_000, 10_000, 30_000]

/**
 * How long to wait before reconnecting attempt `attempt` (0-based): 1, 2, 5,
 * 10, then 30 s, each ±30 % so tabs dropped together don't all come back at
 * the same moment.
 */
export function reconnectDelay(attempt: number, random: () => number): number {
  const base = DELAYS[Math.min(attempt, DELAYS.length - 1)]
  return Math.round(base * (0.7 + 0.6 * random()))
}
