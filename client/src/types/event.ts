export interface Seat {
  id: string;
  eventId: string;
  rowId: string;
  number: number;
}

export interface Row {
  id: string;
  sectionId: string;
  name: string;
  seats: Seat[];
}

export interface Section {
  id: string;
  eventId: string;
  name: string;
  pricePoisha: number;
  rows: Row[];
}

export interface EventSummary {
  id: string;
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  organizerId?: string;
  sections?: {
    id: string;
    name: string;
    pricePoisha: number;
    rows: {
      id: string;
      _count: { seats: number };
    }[];
  }[];
}

export interface EventDetail {
  id: string;
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  organizerId: string;
  createdAt: string;
  sections: Section[];
}

export interface RowInput {
  name: string;
  seats: number;
}

export interface SectionInput {
  name: string;
  pricePoisha: number;
  rows: RowInput[];
}

export interface EventFormPayload {
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  sections: SectionInput[];
}

export interface SeatAvailability {
  id: string;
  section: string;
  pricePoisha: number;
  row: string;
  number: number;
  taken: boolean;
}

export interface EventSeatsResponse {
  event: EventDetail;
  seats: SeatAvailability[];
  serverTime: string;
}

export interface RuleViolation {
  rule: string;
  seats: string[];
  message: string;
}

export interface BookingTicket {
  id: string;
  bookingSeatId: string;
  code: string;
  createdAt: string;
}

export interface BookingSeatRecord {
  id: string;
  bookingId: string;
  seatId: string;
  netPoisha: number | null;
  cancelled: boolean;
  taken: boolean;
  refundedPoisha: number;
  ticket: BookingTicket | null;
  seat: {
    id: string;
    number: number;
    row: {
      id: string;
      name: string;
      section: {
        id: string;
        name: string;
        pricePoisha: number;
      };
    };
  };
}

export interface BookingRecord {
  id: string;
  eventId: string;
  customerId: string;
  status:
    | "HELD"
    | "PAID"
    | "EXPIRED"
    | "CANCELLED"
    | "REFUND_REQUIRED"
    | "AMOUNT_MISMATCH"
    | "REFUNDED";
  couponCode: string | null;
  grossPoisha: number | null;
  earlyBirdPoisha: number | null;
  discountPoisha: number | null;
  discountName: string | null;
  feePoisha: number | null;
  vatPoisha: number | null;
  payablePoisha: number | null;
  createdAt: string;
  event: {
    id: string;
    name: string;
    startsAt: string;
  };
  seats: BookingSeatRecord[];
}

export interface HoldPricing {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
  earlyBirdLabel?: string | null;
}

export interface CouponFeedback {
  applied: boolean;
  code: string | null;
  reason?: string;
}

export interface HoldResponse {
  holdId: string;
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  serverTime: string;
  couponCode?: string | null;
  pricing: HoldPricing;
  couponFeedback?: CouponFeedback;
}

export interface DailyReportRow {
  date: string;
  bookingsCount: number;
  revenuePoisha: number;
}

export interface SectionOccupancyRow {
  sectionId: string;
  name: string;
  pricePoisha: number;
  totalSeats: number;
  seatsSold: number;
  occupancyPercent: number;
  refundsPaidPoisha: number;
}

export interface SectionReportResponse {
  sections: SectionOccupancyRow[];
  totals: {
    totalSeats: number;
    seatsSold: number;
    occupancyPercent: number;
    refundsPaidPoisha: number;
  };
}

export interface BookingReportItem {
  id: string;
  status: string;
  customerEmail: string;
  customerName: string;
  payablePoisha: number;
  seatCount: number;
  refundedPoisha: number;
  createdAt: string;
}

export interface BookingReportResponse {
  items: BookingReportItem[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}
