export interface RefundTierInput {
  hours: number;
  percent: number;
}

const DEFAULT_REFUND_TIERS: RefundTierInput[] = [
  { hours: 72, percent: 90 },
  { hours: 24, percent: 50 },
];

function roundHalfUp(numerator: number, denominator: number): number {
  const quotient = Math.trunc(numerator / denominator);
  const remainder = numerator % denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

export function refundPerSeat(
  netPoisha: number,
  startsAt: Date,
  at: Date,
  tiers: RefundTierInput[] = DEFAULT_REFUND_TIERS,
): number {
  if (netPoisha <= 0) return 0;

  const msUntilStart = startsAt.getTime() - at.getTime();
  const effectiveTiers = tiers.length > 0 ? tiers : DEFAULT_REFUND_TIERS;
  const sortedTiers = [...effectiveTiers].sort((a, b) => b.hours - a.hours);

  for (const tier of sortedTiers) {
    if (msUntilStart >= tier.hours * 3_600_000) {
      const basisPoints = Math.round(tier.percent * 100);
      return roundHalfUp(netPoisha * basisPoints, 10_000);
    }
  }

  return 0;
}
