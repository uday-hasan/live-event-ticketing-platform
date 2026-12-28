# Desicion

## How does your database make a double sale impossible: row locks, a constraint, an isolation level, or a mix? Name the alternative you rejected and why.

- I use mix, because a single process can't handle all the cases.

## Only two free seats remain, side by side, and a customer wants one. The lonely-seat rule blocks them. Should it? Decide, implement it, and keep TC-02 and TC-03 passing

- Based on our logic, it shouldn't. And as for TC-02 first one blocked because a single seat remain alone and 2nd one allowed because a single seat remain because it's the corner seat.

## he payment succeeds one minute after the hold expired. What happens when the seats are still free, and what when somebody else already bought them? What does the customer see?

- N/A

## List your booking states and the allowed transitions. What stops an illegal transition?

-N/A

## Explain your seat map design: how a customer finds good seats on a small phone, what you put first, and one idea you tried and dropped. Add one mobile and one desktop screenshot of the seat map to the repository.

- Customer can see all seat in the single view without horizontal scrolling. My first idea was all seat of a section will scrolled horizontally but it's not seems user froendly.

## A browser misses 20 WebSocket messages while its network is down. How does it notice, and how does it catch up?

- We handle it using ping pong event. When network drops, socket server will be close, then it will try to reconnect.

## One popular event goes on sale and 20,000 people open the seat map in the same minute. What breaks first in your system, and what would you change, in which order? Write only; do not build it.

- Seeing seat map, runs a write transection(expireStaleHolds), load the full event. Every seat chnage by websocket loads loadsSeat(), so 1 action will affect 20000 browser.
- Make cache of static event.

# Checkpoint

## Row E is empty. At the same instant one customer holds E-1 and E-2, another holds E-4 and E-5. Each request is valid on its own. What goes wrong if you lock only the requested seats, and what do you lock instead?

- If I lock E-1,2 then I can't lock E-4,5 because E-3 become alone. So in this case I will E-3,4 then E5 will be alone by lonely rule(last row seat)

# Before writing the engine: explain why money in a float is risky, and show by hand how the service fee and the VAT in TC-11 are rounded.

- System store everything as binary, and some decimal number can't be represented perfectly in binary
- TC-11 inputs:
- Seats: H-1, H-2, H-3, H-4 (4 seats in SILVER 1,275 BDT = 127,500 poisha each)
- Server time: 31 Dec 2026 23:59:59 (Asia/Dhaka) (before 1 Jan 2027 00:00 +06:00)
- Coupon: STAGE15
- Gross: 4 × 127,500 = 510,000 poisha (5,100.00 BDT)
- P1 Early Bird: 127,500 × 12 / 100 = 15,300 poisha per seat → 4 × 15,300 = 61,200 poisha (612.00 BDT)
- Subtotal: 510,000 - 61,200 = 448,800 poisha (4,488.00 BDT)
- STAGE15: subtotal >= 500,000 poisha (5,000 BDT). Since 448,800 < 500,000, STAGE15 does not apply (0)
- 448,800 × 8 / 100 = 35,904 poisha (359.04 BDT)
- Subtotal − Discount: 448,800 - 35,904 = 412,896 poisha (4,128.96 BDT)
- Service Fee : 412,896×250​=10,000103,224,000​=10,322 remainder 4,000 (i.e. 10,322.4 poisha)
- Half-up check:  
   2×remainder=8,000<10,000
  (.4 < .5), so it rounds down to 10,322 poisha (103.22 BDT).
  Since 4,000 ≤ 10,322 ≤ 15,000, clamping keeps 10,322 poisha (103.22 BDT).

- VAT (5% of Subtotal - Discount + Service Fee)
  Base using the rounded service fee:  
   412,896+10,322=423,218 poisha
  Exact numerator/denominator:  
   423,218×50010,000=211,609,00010,000=21,160 remainder 9,000
  10,000423,218×500​=10,000211,609,000​=21,160 remainder 9,000
- Half-up check:  
   2×remainder=18,000≥10,000
  (.9 ≥ .5), so it rounds up to 21,161 poisha (211.61 BDT).

- Payable (rounded half-up to whole BDT = 100 poisha)
  Unrounded total: 423,218 + 21,161 = 444,379 poisha (4,443.79 BDT).
  Remainder mod 100 is 79 ≥ 50, so Payable rounds up to 444,400 poisha (4,444 BDT).

## Your server commits the payment, then crashes before it answers the webhook and before it queues the ticket job. Walk through what happens next, step by step.

- N/A

## Why can page 5,000 of the booking list be slow even with an index, and what did you do about it?

- I will use cursor pagination
