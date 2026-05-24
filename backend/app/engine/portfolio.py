"""Order management, positions, PnL, margin model.

Margin model (per user spec):
- 50% initial margin requirement => 2x buying power on cash
- Margin used = max(0, gross position value − cash)
- 12% APR interest accrues daily on margin used (deducted from cash)
"""
from __future__ import annotations
import time
import uuid

from ..models import (
    Fill, OrderRequest, Position, PortfolioSnapshot, Quote,
)


MARGIN_REQUIREMENT = 0.50          # 50% — Reg T style
LEVERAGE = 1 / MARGIN_REQUIREMENT  # = 2.0x
MARGIN_APR = 0.12
DAILY_MARGIN_RATE = MARGIN_APR / 365
COMMISSION_PER_TRADE = 1.00
COMMISSION_BPS = 0.0005            # 5 bps per notional
SLIPPAGE_BPS = 0.0008              # 8 bps adverse slippage on market orders


class Portfolio:
    def __init__(self, starting_cash: float = 25_000.0):
        self.cash: float = starting_cash
        self.positions: dict[str, dict] = {}  # symbol -> {qty, avg, realized}
        self.fills: list[Fill] = []
        self.equity_curve: list[tuple[int, float]] = [(int(time.time()), starting_cash)]
        self._day_start_equity: float = starting_cash
        self.interest_paid_total: float = 0.0

    # ------------------------------------------------------------------
    def place(self, req: OrderRequest, qmap: dict[str, Quote]) -> Fill:
        q = qmap.get(req.symbol)
        if not q:
            raise ValueError(f"Unknown symbol {req.symbol}")

        if req.type == "MARKET":
            base = q.ask if req.side == "BUY" else q.bid
            price = base * (1 + SLIPPAGE_BPS * (1 if req.side == "BUY" else -1))
        elif req.type == "LIMIT":
            assert req.limit_price is not None
            ref = q.ask if req.side == "BUY" else q.bid
            if (req.side == "BUY" and req.limit_price < ref) or (
                req.side == "SELL" and req.limit_price > ref
            ):
                raise ValueError("Limit price not marketable in this prototype")
            price = req.limit_price
        else:  # STOP — fire as market
            base = q.ask if req.side == "BUY" else q.bid
            price = base * (1 + SLIPPAGE_BPS * (1 if req.side == "BUY" else -1))

        signed_qty = req.qty if req.side == "BUY" else -req.qty
        notional = abs(signed_qty) * price
        commission = max(COMMISSION_PER_TRADE, notional * COMMISSION_BPS)

        projected_gross = self._projected_gross(req.symbol, signed_qty, price, qmap)
        equity_after = self.equity(qmap) - commission
        max_gross = equity_after * LEVERAGE
        if projected_gross > max_gross + 1e-6:
            raise ValueError(
                f"Insufficient buying power. Need ${projected_gross:,.0f} gross, "
                f"max ${max_gross:,.0f} at {LEVERAGE:.0f}x leverage."
            )

        pos = self.positions.get(req.symbol) or {"qty": 0.0, "avg": 0.0, "realized": 0.0}
        new_qty = pos["qty"] + signed_qty
        if pos["qty"] == 0 or (pos["qty"] > 0) == (signed_qty > 0):
            total_cost = pos["avg"] * pos["qty"] + price * signed_qty
            pos["avg"] = total_cost / new_qty if new_qty != 0 else 0.0
        else:
            closing_qty = min(abs(signed_qty), abs(pos["qty"]))
            direction = 1 if pos["qty"] > 0 else -1
            pos["realized"] += (price - pos["avg"]) * closing_qty * direction
            if abs(signed_qty) > abs(pos["qty"]):
                pos["avg"] = price
        pos["qty"] = new_qty
        if abs(pos["qty"]) < 1e-9:
            pos["qty"] = 0.0
            pos["avg"] = 0.0
        self.positions[req.symbol] = pos

        self.cash -= signed_qty * price + commission

        fill = Fill(
            order_id=str(uuid.uuid4())[:8],
            symbol=req.symbol, side=req.side, qty=req.qty,
            price=round(price, 4),
            timestamp=int(time.time()),
            commission=round(commission, 2),
        )
        self.fills.append(fill)
        self.fills = self.fills[-200:]
        return fill

    # ------------------------------------------------------------------
    def _projected_gross(self, sym: str, signed_qty: float, price: float,
                         qmap: dict[str, Quote]) -> float:
        gross = 0.0
        touched = False
        for s, p in self.positions.items():
            q = qmap.get(s)
            last = q.last if q else p["avg"]
            qty = p["qty"]
            if s == sym:
                qty += signed_qty
                touched = True
            gross += abs(qty) * last
        if not touched:
            gross += abs(signed_qty) * price
        return gross

    def positions_market_value(self, qmap: dict[str, Quote]) -> float:
        return sum(pos["qty"] * (qmap[s].last if s in qmap else pos["avg"])
                   for s, pos in self.positions.items())

    def gross_exposure(self, qmap: dict[str, Quote]) -> float:
        return sum(abs(pos["qty"]) * (qmap[s].last if s in qmap else pos["avg"])
                   for s, pos in self.positions.items())

    def equity(self, qmap: dict[str, Quote]) -> float:
        return self.cash + self.positions_market_value(qmap)

    def buying_power(self, qmap: dict[str, Quote]) -> float:
        used = self.gross_exposure(qmap)
        return max(0.0, self.equity(qmap) * LEVERAGE - used)

    def margin_used(self, qmap: dict[str, Quote]) -> float:
        gross = self.gross_exposure(qmap)
        return max(0.0, gross - max(0.0, self.cash))

    # ------------------------------------------------------------------
    def accrue_daily_interest(self, qmap: dict[str, Quote]) -> float:
        used = self.margin_used(qmap)
        if used <= 0:
            return 0.0
        interest = used * DAILY_MARGIN_RATE
        self.cash -= interest
        self.interest_paid_total += interest
        return interest

    # ------------------------------------------------------------------
    def snapshot(self, qmap: dict[str, Quote]) -> PortfolioSnapshot:
        eq = self.equity(qmap)
        positions: list[Position] = []
        for sym, pos in self.positions.items():
            q = qmap.get(sym)
            last = q.last if q else pos["avg"]
            upnl = (last - pos["avg"]) * pos["qty"]
            positions.append(Position(
                symbol=sym,
                qty=round(pos["qty"], 6),
                avg_price=round(pos["avg"], 4),
                last=round(last, 4),
                unrealized_pnl=round(upnl, 2),
                realized_pnl=round(pos["realized"], 2),
            ))
        day_pnl = eq - self._day_start_equity
        total_pnl = eq - self.equity_curve[0][1]
        return PortfolioSnapshot(
            cash=round(self.cash, 2),
            equity=round(eq, 2),
            buying_power=round(self.buying_power(qmap), 2),
            margin_used=round(self.margin_used(qmap), 2),
            day_pnl=round(day_pnl, 2),
            total_pnl=round(total_pnl, 2),
            positions=positions,
        )

    def mark(self, qmap: dict[str, Quote]) -> None:
        self.equity_curve.append((int(time.time()), self.equity(qmap)))
        if len(self.equity_curve) > 5000:
            self.equity_curve = self.equity_curve[-5000:]

    def roll_day(self, qmap: dict[str, Quote]) -> float:
        """Called once per in-game day. Accrues interest, resets day-start."""
        interest = self.accrue_daily_interest(qmap)
        self._day_start_equity = self.equity(qmap)
        return interest
