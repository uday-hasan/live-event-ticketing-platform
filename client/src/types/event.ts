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

export interface HoldResponse {
  holdId: string;
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  serverTime: string;
}

export interface RuleViolation {
  rule: string;
  seats: string[];
  message: string;
}
