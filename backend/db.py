import sqlite3
from pathlib import Path
from typing import Optional
from datetime import date, timedelta

DB_PATH = Path(__file__).resolve().parent / "spend.db"

CATEGORIES = [
    "飲食", "交通", "購物", "旅遊", "娛樂訂閱", "居住帳單", "AI工具", "其他"
]

PAYMENT_METHODS = [
    "現金", "信用卡", "八達通", "轉數快", "Apple Pay", "其他"
]

SOURCES = ["收據圖", "銀行截圖", "文字"]

SEED_TRANSACTIONS = [
    # 2026-12 (當月)
    ("2026-12-01", "expense", "7-Eleven", "7-Eleven", "飲食", 45.0, "HKD", 1.0, 45.0, "八達通", "文字", "早餐三明治", None, 0),
    ("2026-12-02", "expense", "MTR", "MTR", "交通", 12.0, "HKD", 1.0, 12.0, "八達通", "文字", "往返港島", None, 0),
    ("2026-12-03", "expense", "Starbucks", "Starbucks Coffee", "飲食", 52.0, "HKD", 1.0, 52.0, "信用卡", "文字", "美式咖啡", None, 0),
    ("2026-12-05", "expense", "Amazon", "Amazon.com", "購物", 89.0, "USD", 7.75, 689.75, "信用卡", "文字", "行動電源", None, 0),
    ("2026-12-08", "expense", "Netflix", "Netflix.com", "娛樂訂閱", 99.0, "HKD", 1.0, 99.0, "信用卡", "銀行截圖", "月費", None, 0),
    ("2026-12-10", "expense", "CLP", "中國光華電燈", "居住帳單", 340.0, "HKD", 1.0, 340.0, "轉數快", "銀行截圖", "電費", None, 0),
    ("2026-12-12", "expense", "Cafe de Coral", "Cafe de Coral", "飲食", 68.0, "HKD", 1.0, 68.0, "現金", "文字", "午餐", None, 0),
    ("2026-12-14", "expense", "OpenAI", "OpenAI API", "AI工具", 20.0, "USD", 7.75, 155.0, "信用卡", "文字", "API 使用額度", None, 0),
    # 2026-11 (上月，用來計算比較)
    ("2026-11-03", "expense", "Starbucks", "Starbucks Coffee", "飲食", 52.0, "HKD", 1.0, 52.0, "信用卡", "文字", "咖啡", None, 0),
    ("2026-11-10", "expense", "CLP", "中國光華電燈", "居住帳單", 300.0, "HKD", 1.0, 300.0, "轉數快", "銀行截圖", "電費", None, 0),
    ("2026-11-15", "expense", "MTR", "MTR", "交通", 10.0, "HKD", 1.0, 10.0, "八達通", "文字", "車費", None, 0),
    ("2026-11-20", "expense", "Cafe de Coral", "Cafe de Coral", "飲食", 68.0, "HKD", 1.0, 68.0, "現金", "文字", "午餐", None, 0),
    ("2026-11-25", "expense", "Netflix", "Netflix.com", "娛樂訂閱", 99.0, "HKD", 1.0, 99.0, "信用卡", "銀行截圖", "月費", None, 0),
    # 2026-10 ~ 2026-07 (用來畫 12 個月趨勢圖)
    ("2026-10-05", "expense", "7-Eleven", "7-Eleven", "飲食", 40.0, "HKD", 1.0, 40.0, "八達通", "文字", None, None, 0),
    ("2026-10-12", "expense", "MTR", "MTR", "交通", 15.0, "HKD", 1.0, 15.0, "八達通", "文字", None, None, 0),
    ("2026-09-08", "expense", "Cafe de Coral", "Cafe de Coral", "飲食", 70.0, "HKD", 1.0, 70.0, "現金", "文字", None, None, 0),
    ("2026-09-20", "expense", "Amazon", "Amazon.com", "購物", 150.0, "HKD", 1.0, 150.0, "信用卡", "文字", None, None, 0),
    ("2026-08-03", "expense", "CLP", "中國光華電燈", "居住帳單", 320.0, "HKD", 1.0, 320.0, "轉數快", "銀行截圖", None, None, 0),
    ("2026-07-15", "expense", "Starbucks", "Starbucks Coffee", "飲食", 55.0, "HKD", 1.0, 55.0, "信用卡", "文字", None, None, 0),
]


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                kind TEXT NOT NULL DEFAULT 'expense',
                merchant TEXT NOT NULL DEFAULT '',
                merchant_raw TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT '',
                amount_orig REAL NOT NULL DEFAULT 0,
                currency TEXT NOT NULL DEFAULT 'HKD',
                rate REAL NOT NULL DEFAULT 1,
                amount_hkd REAL NOT NULL DEFAULT 0,
                payment_method TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT '文字',
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                duplicate_of INTEGER,
                is_fixed INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        # 只有空表才 seed，避免重複插入
        count = conn.execute("SELECT COUNT(*) AS c FROM transactions").fetchone()["c"]
        if count == 0:
            conn.executemany(
                """
                INSERT INTO transactions
                (date, kind, merchant, merchant_raw, category, amount_orig,
                 currency, rate, amount_hkd, payment_method, source, note,
                 created_at, duplicate_of, is_fixed)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)
                """,
                [
                    (*row[:13], row[13] if len(row) > 13 else 0)
                    for row in SEED_TRANSACTIONS
                ],
            )
        # 為舊資料遷移：如果沒有 is_fixed 欄位，嘗試加入（舊資料庫可能沒這個欄位）
        try:
            conn.execute("ALTER TABLE transactions ADD COLUMN is_fixed INTEGER NOT NULL DEFAULT 0")
            conn.commit()
        except sqlite3.OperationalError:
            # 欄位已存在，忽略
            pass
        conn.commit()
    finally:
        conn.close()


def dict_from_row(row: sqlite3.Row) -> dict:
    return {k: row[k] for k in row.keys()}


def query_transactions(
    month: Optional[str] = None,
    category: Optional[str] = None,
    payment_method: Optional[str] = None,
    merchant: Optional[str] = None,
    is_fixed: Optional[int] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
) -> list[dict]:
    conn = get_conn()
    try:
        sql = "SELECT * FROM transactions WHERE 1=1"
        params: list = []
        if month:
            sql += " AND date LIKE ? || '%'"
            params.append(month)
        if category:
            sql += " AND category = ?"
            params.append(category)
        if payment_method:
            sql += " AND payment_method = ?"
            params.append(payment_method)
        if merchant:
            sql += " AND (merchant LIKE ? OR merchant_raw LIKE ?)"
            params.append(f"%{merchant}%")
            params.append(f"%{merchant}%")
        if is_fixed is not None:
            sql += " AND is_fixed = ?"
            params.append(is_fixed)
        sql += " ORDER BY date DESC, created_at DESC"
        if limit is not None:
            sql += " LIMIT ?"
            params.append(limit)
        if offset is not None:
            sql += " OFFSET ?"
            params.append(offset)
        rows = conn.execute(sql, params).fetchall()
        return [dict_from_row(r) for r in rows]
    finally:
        conn.close()


def create_transaction(payload: dict) -> dict:
    conn = get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO transactions
            (date, kind, merchant, merchant_raw, category, amount_orig,
             currency, rate, amount_hkd, payment_method, source, note,
             created_at, duplicate_of, is_fixed)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?, ?)
            """,
            (
                payload.get("date"),
                payload.get("kind", "expense"),
                payload.get("merchant", ""),
                payload.get("merchant_raw", ""),
                payload.get("category", ""),
                payload.get("amount_orig", 0),
                payload.get("currency", "HKD"),
                payload.get("rate", 1),
                payload.get("amount_hkd", 0),
                payload.get("payment_method", ""),
                payload.get("source", "文字"),
                payload.get("note", ""),
                payload.get("created_at"),
                payload.get("duplicate_of"),
                payload.get("is_fixed", 0),
            ),
        )
        conn.commit()
        new_id = cur.lastrowid
        row = conn.execute("SELECT * FROM transactions WHERE id = ?", (new_id,)).fetchone()
        return dict_from_row(row)
    finally:
        conn.close()


def get_summary(month: str) -> dict:
    conn = get_conn()
    try:
        # 當月總額（所有支出，包含固定支出）
        row = conn.execute(
            "SELECT COALESCE(SUM(amount_hkd), 0) AS total FROM transactions WHERE date LIKE ? || '%'",
            (month,),
        ).fetchone()
        month_total = float(row["total"])

        # 上月
        y, m = month.split("-")
        y, m = int(y), int(m)
        prev_m = m - 1
        prev_y = y
        if prev_m < 1:
            prev_m = 12
            prev_y -= 1
        prev_month = f"{prev_y}-{prev_m:02d}"

        row = conn.execute(
            "SELECT COALESCE(SUM(amount_hkd), 0) AS total FROM transactions WHERE date LIKE ? || '%'",
            (prev_month,),
        ).fetchone()
        prev_total = float(row["total"])

        change_pct = None
        if prev_total > 0:
            change_pct = round((month_total - prev_total) / prev_total * 100, 1)

        return {
            "month": month,
            "month_total_hkd": month_total,
            "prev_month": prev_month,
            "prev_total_hkd": prev_total,
            "change_pct": change_pct,
        }
    finally:
        conn.close()


def get_by_category(month: str) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT category,
                   COUNT(*) AS count,
                   COALESCE(SUM(amount_hkd), 0) AS total_hkd
            FROM transactions
            WHERE date LIKE ? || '%'
            GROUP BY category
            ORDER BY total_hkd DESC
            """,
            (month,),
        ).fetchall()
        return [dict_from_row(r) for r in rows]
    finally:
        conn.close()


def get_monthly() -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT substr(date, 1, 7) AS month,
                   COALESCE(SUM(amount_hkd), 0) AS total_hkd
            FROM transactions
            GROUP BY substr(date, 1, 7)
            ORDER BY month DESC
            LIMIT 12
            """,
        ).fetchall()
        return [dict_from_row(r) for r in rows]
    finally:
        conn.close()


def get_daily_last_30_days() -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT date,
                   COALESCE(SUM(amount_hkd), 0) AS total_hkd,
                   COALESCE(SUM(CASE WHEN is_fixed = 1
                                     THEN amount_hkd ELSE 0 END), 0) AS fixed_hkd,
                   COALESCE(SUM(CASE WHEN is_fixed = 0 OR is_fixed IS NULL
                                     THEN amount_hkd ELSE 0 END), 0) AS flexible_hkd
            FROM transactions
            WHERE date >= date('now', '-29 days')
            GROUP BY date
            ORDER BY date ASC
            """,
        ).fetchall()
        return [dict_from_row(r) for r in rows]
    finally:
        conn.close()


def get_daily_limit(
    salary: float,
    mpf_rate: float = 0.05,
    savings_rate: float = 0.30,
    month: Optional[str] = None,
) -> dict:
    """
    計算每日支出安全線（只計算非固定支出，固定支出如房租、還款不影響每日額度）。

    公式：
      實際到手 = 薪金 × (1 − MPF)
      目標儲蓄 = 薪金 × 儲蓄比例
      每月可用基數 = 實際到手 − 目標儲蓄 − 當月固定支出總額
      基礎每日安全線 = 每月可用基數 ÷ 該月總日數

      每日可用金額 = 基礎每日安全線 + 累積結餘
      累積結餘 = Σ (基礎每日安全線 − 當日靈活開支)，從月份第一天到昨日

    回傳：
      {
        "base_daily_limit": 基礎每日安全線,
        "daily_available": 今日可用金額 (基礎安全線 + 累積結餘),
        "cumulative_surplus": 累積結餘,
        "month_fixed_total": 當月固定支出總額,
        "month_flexible_total": 當月靈活開支總額,
        "days_in_month": 該月總日數,
        "days_passed": 已過天數,
        "days_remaining": 餘下天數,
        "daily_breakdown": [{"date": ..., "spent": ..., "surplus": ..., "cumulative": ...}, ...]
      }
    """
    conn = get_conn()
    try:
        # 確定月份
        if month is None:
            month = date.today().strftime("%Y-%m")

        y, m = month.split("-")
        y, m = int(y), int(m)

        # 該月總日數
        if m == 12:
            next_month = date(y + 1, 1, 1)
        else:
            next_month = date(y, m + 1, 1)
        last_day = next_month - timedelta(days=1)
        days_in_month = last_day.day

        # 今日日期（用於判斷「已過天數」和「昨日結餘」）
        today = date.today()
        current_month_str = today.strftime("%Y-%m")
        is_current_month = month == current_month_str
        today_str = today.strftime("%Y-%m-%d")

        # 計算實際到手
        take_home = salary * (1 - mpf_rate)
        target_savings = salary * savings_rate

        # 當月固定支出總額（is_fixed = 1）
        row = conn.execute(
            "SELECT COALESCE(SUM(amount_hkd), 0) AS total FROM transactions WHERE date LIKE ? || '%' AND is_fixed = 1",
            (month,),
        ).fetchone()
        month_fixed_total = float(row["total"])

        # 當月靈活開支總額（is_fixed = 0 或 NULL）
        row = conn.execute(
            "SELECT COALESCE(SUM(amount_hkd), 0) AS total FROM transactions WHERE date LIKE ? || '%' AND (is_fixed = 0 OR is_fixed IS NULL)",
            (month,),
        ).fetchone()
        month_flexible_total = float(row["total"])

        # 每月可用基數
        monthly_available = take_home - target_savings - month_fixed_total

        # 基礎每日安全線
        base_daily_limit = monthly_available / days_in_month if days_in_month > 0 else 0

        # 計算累積結餘：從 1 號到昨日（或截至今日若今日已過）
        # 只計算到「昨日」，因為今日還沒結束，今日的支出不應影響今日的可用金額
        # 但若是查詢過去月份，則計算整個月
        if is_current_month:
            end_date = today - timedelta(days=1)  # 昨日
        else:
            end_date = last_day  # 過去月份計算到月底

        start_date = date(y, m, 1)

        cumulative_surplus = 0.0
        daily_breakdown = []

        d = start_date
        while d <= end_date:
            date_str = d.strftime("%Y-%m-%d")
            row = conn.execute(
                "SELECT COALESCE(SUM(amount_hkd), 0) AS total FROM transactions WHERE date = ? AND (is_fixed = 0 OR is_fixed IS NULL)",
                (date_str,),
            ).fetchone()
            spent = float(row["total"])
            daily_surplus = base_daily_limit - spent
            cumulative_surplus += daily_surplus
            daily_breakdown.append({
                "date": date_str,
                "spent": round(spent, 2),
                "surplus": round(daily_surplus, 2),
                "cumulative": round(cumulative_surplus, 2),
            })
            d += timedelta(days=1)

        # 今日可用金額 = 基礎安全線 + 累積結餘（截至昨日）
        daily_available = base_daily_limit + cumulative_surplus

        # 已過天數（包括今日）
        if is_current_month:
            days_passed = today.day
            days_remaining = days_in_month - today.day + 1
        else:
            days_passed = days_in_month
            days_remaining = 0

        return {
            "month": month,
            "base_daily_limit": round(base_daily_limit, 2),
            "daily_available": round(daily_available, 2),
            "cumulative_surplus": round(cumulative_surplus, 2),
            "month_fixed_total": round(month_fixed_total, 2),
            "month_flexible_total": round(month_flexible_total, 2),
            "monthly_available": round(monthly_available, 2),
            "days_in_month": days_in_month,
            "days_passed": days_passed,
            "days_remaining": days_remaining,
            "daily_breakdown": daily_breakdown,
        }
    finally:
        conn.close()
