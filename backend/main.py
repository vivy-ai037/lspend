from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List

import db

app = FastAPI(title="L.S.P.E.N.D Backend", version="1.0.0")

# 開發階段允許前端跨域請求；生產環境請把 allow_origins 改成你的 domain
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TransactionIn(BaseModel):
    date: str
    kind: Optional[str] = "expense"
    merchant: str = ""
    merchant_raw: Optional[str] = ""
    category: str = ""
    amount_orig: float = 0
    currency: Optional[str] = "HKD"
    rate: Optional[float] = 1
    amount_hkd: float = 0
    payment_method: Optional[str] = ""
    source: Optional[str] = "文字"
    note: Optional[str] = ""
    created_at: Optional[str] = None
    duplicate_of: Optional[int] = None
    is_fixed: Optional[int] = 0


class TransactionOut(BaseModel):
    id: int
    date: str
    kind: str
    merchant: str
    merchant_raw: str
    category: str
    amount_orig: float
    currency: str
    rate: float
    amount_hkd: float
    payment_method: str
    source: str
    note: str
    created_at: str
    duplicate_of: Optional[int] = None
    is_fixed: Optional[int] = 0


@app.on_event("startup")
def startup():
    db.init_db()


@app.get("/api/transactions", response_model=List[TransactionOut])
def list_transactions(
    month: Optional[str] = None,
    category: Optional[str] = None,
    payment_method: Optional[str] = None,
    merchant: Optional[str] = None,
    is_fixed: Optional[int] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
):
    return db.query_transactions(
        month, category, payment_method, merchant, is_fixed, limit, offset
    )


@app.post("/api/transactions", response_model=TransactionOut, status_code=201)
def create_transaction(tx: TransactionIn):
    try:
        return db.create_transaction(tx.model_dump())
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/stats/summary")
def stats_summary(month: str):
    return db.get_summary(month)


@app.get("/api/stats/by-category")
def stats_by_category(month: str):
    return db.get_by_category(month)


@app.get("/api/stats/monthly")
def stats_monthly():
    return db.get_monthly()


@app.get("/api/stats/daily-last-30-days")
def stats_daily_last_30_days():
    return db.get_daily_last_30_days()


@app.get("/api/stats/daily-limit")
def stats_daily_limit(
    salary: float,
    month: Optional[str] = None,
    mpf_rate: Optional[float] = 0.05,
    savings_rate: Optional[float] = 0.30,
):
    return db.get_daily_limit(salary, mpf_rate, savings_rate, month)


@app.get("/health")
def health():
    return {"status": "ok"}
