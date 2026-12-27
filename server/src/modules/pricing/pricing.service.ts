export interface PriceableSeat {
  id: string;
  rowName: string;
  number: number;
  sectionName: string;
  pricePoisha: number;
}

export interface PromotionRule {
  name: string;
  percent: number;
  cutoffAt: Date;
  sectionNames: string[];
}

export interface CouponRule {
  code: string;
  percent: number;
  capPoisha: number;
  thresholdPoisha: number;
  cutoffAt: Date;
}

export interface FeeRuleInput {
  percent: number;
  minPoisha: number;
  maxPoisha: number;
}

export interface VatRuleInput {
  percent: number;
}

export interface PricedBooking {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
}

const EARLY_BIRD_CUTOFF = new Date("2027-01-01T00:00:00+06:00");
const STAGE15_CUTOFF = new Date("2027-01-10T00:00:00+06:00");

const PricingService = {
  roundHalfUp: (numerator: number, denominator: number): number => {
    const quotient = Math.trunc(numerator / denominator);
    const remainder = numerator % denominator;
    return remainder * 2 >= denominator ? quotient + 1 : quotient;
  },
  roundPercentHalfUp: (amountPoisha: number, percent: number): number => {
    const basisPoints = Math.round(percent * 100);
    return PricingService.roundHalfUp(amountPoisha * basisPoints, 10_000);
  },
  priceBooking: (
    seats: PriceableSeat[],
    promotions: PromotionRule[],
    coupon: CouponRule | null,
    at: Date,
    feeRule: FeeRuleInput = {
      percent: 2.5,
      minPoisha: 4_000,
      maxPoisha: 15_000,
    },
    vatRule: VatRuleInput = { percent: 5 },
    couponCode?: string,
  ): PricedBooking => {
    const grossPoisha = seats.reduce((sum, s) => sum + s.pricePoisha, 0);

    const earlyBirdRule = promotions.find((p) => p.name === "P1") ?? {
      name: "P1",
      percent: 12,
      cutoffAt: EARLY_BIRD_CUTOFF,
      sectionNames: ["GOLD", "SILVER"],
    };

    let earlyBirdPoisha = 0;
    const afterEarlyBird = seats.map((seat) => {
      const eligible =
        at.getTime() < earlyBirdRule.cutoffAt.getTime() &&
        earlyBirdRule.sectionNames
          .map((n) => n.toUpperCase())
          .includes(seat.sectionName.toUpperCase());

      const eb = eligible
        ? PricingService.roundPercentHalfUp(
            seat.pricePoisha,
            earlyBirdRule.percent,
          )
        : 0;
      earlyBirdPoisha += eb;
      return { seat, afterEb: seat.pricePoisha - eb };
    });

    const subtotalPoisha = grossPoisha - earlyBirdPoisha;

    const p2Discount =
      seats.length >= 4
        ? PricingService.roundPercentHalfUp(subtotalPoisha, 8)
        : 0;

    let p3Discount = 0;
    const activeCoupon =
      coupon ??
      (couponCode?.trim().toUpperCase() === "STAGE15"
        ? {
            code: "STAGE15",
            percent: 15,
            capPoisha: 60_000,
            thresholdPoisha: 500_000,
            cutoffAt: STAGE15_CUTOFF,
          }
        : null);

    if (
      activeCoupon &&
      couponCode?.trim().toUpperCase() === activeCoupon.code.toUpperCase() &&
      subtotalPoisha >= activeCoupon.thresholdPoisha &&
      at.getTime() < activeCoupon.cutoffAt.getTime()
    ) {
      const rawP3 = PricingService.roundPercentHalfUp(
        subtotalPoisha,
        activeCoupon.percent,
      );
      p3Discount = Math.min(rawP3, activeCoupon.capPoisha);
    }

    let discountPoisha = 0;
    let discountName = "";
    if (p2Discount >= p3Discount && p2Discount > 0) {
      discountPoisha = p2Discount;
      discountName = "P2";
    } else if (p3Discount > p2Discount) {
      discountPoisha = p3Discount;
      discountName = "P3";
    }

    const discountedSubtotal = subtotalPoisha - discountPoisha;

    const rawFee = PricingService.roundPercentHalfUp(
      discountedSubtotal,
      feeRule.percent,
    );
    const feePoisha = Math.min(
      Math.max(rawFee, feeRule.minPoisha),
      feeRule.maxPoisha,
    );

    const vatPoisha = PricingService.roundPercentHalfUp(
      discountedSubtotal + feePoisha,
      vatRule.percent,
    );

    const rawPayable = discountedSubtotal + feePoisha + vatPoisha;
    const payablePoisha = PricingService.roundHalfUp(rawPayable, 100) * 100;

    const netPoishaBySeat: Record<string, number> = {};
    if (discountPoisha === 0 || subtotalPoisha === 0) {
      for (const item of afterEarlyBird) {
        netPoishaBySeat[item.seat.id] = item.afterEb;
      }
    } else {
      const allocations = afterEarlyBird.map(({ seat, afterEb }) => {
        const numerator = discountPoisha * afterEb;
        const floorShare = Math.trunc(numerator / subtotalPoisha);
        const remainder = numerator % subtotalPoisha;
        return { seat, afterEb, floorShare, remainder };
      });

      const allocatedSum = allocations.reduce((s, a) => s + a.floorShare, 0);
      const leftover = discountPoisha - allocatedSum;

      const ranked = [...allocations].sort((a, b) => {
        if (b.remainder !== a.remainder) return b.remainder - a.remainder;
        const rowCmp =
          a.seat.rowName < b.seat.rowName
            ? -1
            : a.seat.rowName > b.seat.rowName
              ? 1
              : 0;
        if (rowCmp !== 0) return rowCmp;
        return a.seat.number - b.seat.number;
      });

      const bonusSeatIds = new Set(
        ranked.slice(0, leftover).map((a) => a.seat.id),
      );

      for (const item of allocations) {
        const seatDiscount =
          item.floorShare + (bonusSeatIds.has(item.seat.id) ? 1 : 0);
        netPoishaBySeat[item.seat.id] = item.afterEb - seatDiscount;
      }
    }

    return {
      grossPoisha,
      earlyBirdPoisha,
      subtotalPoisha,
      discountPoisha,
      discountName,
      feePoisha,
      vatPoisha,
      payablePoisha,
      netPoishaBySeat,
    };
  },
};
export default PricingService;
