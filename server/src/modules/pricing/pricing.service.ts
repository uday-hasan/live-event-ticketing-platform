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
  sectionNames: string[]; // non-empty => per-seat promo; empty => booking-level promo
  minSeats?: number;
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
  earlyBirdLabel: string | null;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
}

const PricingService = {
  roundHalfUp: (numerator: number, denominator: number): number => {
    const quotient = Math.trunc(numerator / denominator);
    const remainder = numerator % denominator;
    return remainder * 2 >= denominator ? quotient + 1 : quotient;
  },

  roundPercentHalfUp: (amountPoisha: number, percent: number): number => {
    const basisPoints =
      percent >= 100 ? Math.round(percent) : Math.round(percent * 100);
    return PricingService.roundHalfUp(amountPoisha * basisPoints, 10_000);
  },

  priceBooking: (
    seats: PriceableSeat[],
    promotions: PromotionRule[],
    coupon: CouponRule | null,
    at: Date,
    feeRule: FeeRuleInput,
    vatRule: VatRuleInput,
    couponCode?: string,
  ): PricedBooking => {
    // Step 1: Gross
    const grossPoisha = seats.reduce((sum, s) => sum + s.pricePoisha, 0);

    // Step 2: Per-seat promotions (e.g., Early Bird where sectionNames.length > 0)
    const perSeatPromos = promotions.filter(
      (p) =>
        p.sectionNames.length > 0 &&
        at.getTime() < p.cutoffAt.getTime() &&
        seats.length >= (p.minSeats ?? 1),
    );

    let earlyBirdPoisha = 0;
    const appliedSeatPromoNames = new Set<string>();

    const afterEarlyBird = seats.map((seat) => {
      let bestSeatDiscount = 0;
      let bestPromoName: string | null = null;

      for (const promo of perSeatPromos) {
        const matchesSection = promo.sectionNames.some(
          (n) => n.toUpperCase() === seat.sectionName.toUpperCase(),
        );
        if (!matchesSection) continue;

        const discount = PricingService.roundPercentHalfUp(
          seat.pricePoisha,
          promo.percent,
        );
        if (discount > bestSeatDiscount) {
          bestSeatDiscount = discount;
          bestPromoName = promo.name;
        }
      }

      if (bestPromoName && bestSeatDiscount > 0) {
        appliedSeatPromoNames.add(bestPromoName);
      }

      earlyBirdPoisha += bestSeatDiscount;
      return { seat, afterEb: seat.pricePoisha - bestSeatDiscount };
    });

    const subtotalPoisha = grossPoisha - earlyBirdPoisha;
    const earlyBirdLabel =
      appliedSeatPromoNames.size > 0
        ? [...appliedSeatPromoNames].join(", ")
        : null;

    // Step 3: Booking-level promotion vs Coupon (pick larger; tie -> booking promo)
    const bookingPromos = promotions.filter(
      (p) =>
        p.sectionNames.length === 0 &&
        at.getTime() < p.cutoffAt.getTime() &&
        seats.length >= (p.minSeats ?? 1),
    );

    let bestPromoDiscount = 0;
    let bestPromoName = "";
    for (const promo of bookingPromos) {
      const discount = PricingService.roundPercentHalfUp(
        subtotalPoisha,
        promo.percent,
      );
      if (discount > bestPromoDiscount) {
        bestPromoDiscount = discount;
        bestPromoName = promo.name;
      }
    }

    let couponDiscount = 0;
    let matchedCouponCode = "";
    if (
      coupon &&
      couponCode &&
      couponCode.trim().toUpperCase() === coupon.code.toUpperCase() &&
      subtotalPoisha >= coupon.thresholdPoisha &&
      at.getTime() < coupon.cutoffAt.getTime()
    ) {
      const raw = PricingService.roundPercentHalfUp(
        subtotalPoisha,
        coupon.percent,
      );
      couponDiscount = Math.min(raw, coupon.capPoisha);
      matchedCouponCode = coupon.code;
    }

    let discountPoisha = 0;
    let discountName = "";
    if (bestPromoDiscount >= couponDiscount && bestPromoDiscount > 0) {
      discountPoisha = bestPromoDiscount;
      discountName = bestPromoName;
    } else if (couponDiscount > bestPromoDiscount) {
      discountPoisha = couponDiscount;
      discountName = matchedCouponCode;
    }

    const discountedSubtotal = subtotalPoisha - discountPoisha;

    // Step 4: Service fee from DB FeeRule
    const rawFee = PricingService.roundPercentHalfUp(
      discountedSubtotal,
      feeRule.percent,
    );
    const feePoisha = Math.min(
      Math.max(rawFee, feeRule.minPoisha),
      feeRule.maxPoisha,
    );

    // Step 5: VAT from DB VatRule
    const vatPoisha = PricingService.roundPercentHalfUp(
      discountedSubtotal + feePoisha,
      vatRule.percent,
    );

    // Step 6: Payable rounded half-up to whole BDT (100 poisha)
    const rawPayable = discountedSubtotal + feePoisha + vatPoisha;
    const payablePoisha = PricingService.roundHalfUp(rawPayable, 100) * 100;

    // Net price per seat (largest remainder; tie -> rowName asc, then number asc)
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
      earlyBirdLabel,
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

export const priceBooking = PricingService.priceBooking;
export default PricingService;
