from __future__ import annotations

import math


def _is_valid_number(value: float) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


class CoopMember:
    """คลาสสมาชิกสหกรณ์ออมทรัพย์ (อ้างอิงโครงสร้าง OOP และกติกาจาก Bank.py)"""

    def __init__(
        self,
        mid: str,
        name: str,
        share: float = 0.0,
        savings: float = 0.0,
        loan: float = 0.0,
        created_at: str = "",
    ):
        self.id = str(mid).strip()
        self.name = str(name).strip()
        self.share = float(share)
        self.savings = float(savings)
        self.loan = float(loan)
        self.created_at = created_at

    @property
    def max_loan_available(self) -> float:
        return max(0.0, (self.share * 0.9) - self.loan)

    @property
    def net_equity(self) -> float:
        return (self.share + self.savings) - self.loan

    def buy_share(self, amt: float) -> tuple[bool, str]:
        if _is_valid_number(amt) and amt > 0:
            self.share += amt
            return True, f"ซื้อหุ้น {amt:,.2f} บาทสำเร็จ | หุ้นรวม: {self.share:,.2f} บาท"
        return False, "จำนวนเงินต้องมากกว่า 0"

    def deposit(self, amt: float) -> tuple[bool, str]:
        if _is_valid_number(amt) and amt > 0:
            self.savings += amt
            return True, f"ฝากเงิน {amt:,.2f} บาทสำเร็จ | เงินฝากรวม: {self.savings:,.2f} บาท"
        return False, "จำนวนเงินต้องมากกว่า 0"

    def withdraw(self, amt: float) -> tuple[bool, str]:
        if _is_valid_number(amt) and 0 < amt <= self.savings:
            self.savings -= amt
            return True, f"ถอนเงิน {amt:,.2f} บาทสำเร็จ | คงเหลือ: {self.savings:,.2f} บาท"
        return False, "ยอดเงินไม่พอ หรือจำนวนเงินไม่ถูกต้อง"

    def transfer(self, target: CoopMember, amt: float) -> tuple[bool, str]:
        if self.id == target.id:
            return False, "ไม่สามารถโอนเงินให้บัญชีเดียวกันได้"
        if _is_valid_number(amt) and 0 < amt <= self.savings:
            self.savings -= amt
            target.savings += amt
            return True, f"โอน {amt:,.2f} บาท จาก {self.name} -> {target.name} สำเร็จ"
        return False, "โอนไม่สำเร็จ ยอดเงินไม่พอหรือจำนวนเงินไม่ถูกต้อง"

    def request_loan(self, amt: float) -> tuple[bool, str]:
        limit = (self.share * 0.9) - self.loan
        if _is_valid_number(amt) and 0 < amt <= limit:
            self.loan += amt
            self.savings += amt
            return (
                True,
                f"กู้เงิน {amt:,.2f} บาทสำเร็จ | หนี้รวม: {self.loan:,.2f} บาท | เงินฝาก: {self.savings:,.2f} บาท",
            )
        return False, f"เกินวงเงินกู้ (กู้เพิ่มได้สูงสุด {max(0.0, limit):,.2f} บาท)"

    def pay_loan(self, amt: float) -> tuple[bool, str]:
        if _is_valid_number(amt) and 0 < amt <= self.loan:
            self.loan -= amt
            return True, f"ชำระหนี้ {amt:,.2f} บาทสำเร็จ | หนี้คงเหลือ: {self.loan:,.2f} บาท"
        return False, "ยอดชำระไม่ถูกต้อง (ต้องมากกว่า 0 และไม่เกินยอดหนี้คงเหลือ)"

    def calc_returns(self, div_r: float, int_r: float) -> tuple[float, str]:
        ret = (self.share * div_r / 100.0) + (self.savings * int_r / 100.0)
        self.savings += ret
        msg = (
            f"{self.name} รับปันผล+ดอกเบี้ย: +{ret:,.2f} บาท "
            f"(ออมทรัพย์ใหม่: {self.savings:,.2f} บาท)"
        )
        return ret, msg

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "share": round(self.share, 2),
            "savings": round(self.savings, 2),
            "loan": round(self.loan, 2),
            "max_loan_available": round(self.max_loan_available, 2),
            "net_equity": round(self.net_equity, 2),
            "created_at": self.created_at,
        }

    def __str__(self) -> str:
        return (
            f"[{self.id}] {self.name} | หุ้น: {self.share:,.2f} | "
            f"ฝาก: {self.savings:,.2f} | หนี้: {self.loan:,.2f}"
        )
