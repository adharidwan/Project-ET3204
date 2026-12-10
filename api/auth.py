"""Login email + kata sandi, sesi JWT di cookie HttpOnly (ARCHITECTURE §4.12, §11)."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from azure.core.exceptions import ResourceExistsError, ResourceNotFoundError
from fastapi import Depends, HTTPException, Request, Response

from shared import config, credits
from shared.pricing import SIGNUP_BONUS
from shared.storage import Storage, now_iso

COOKIE = "tf_session"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_user(st: Storage, name: str, email: str, password: str, bonus: int = SIGNUP_BONUS) -> dict:
    """Baris `users` (RowKey = email, jadi email otomatis unik), lalu saldo + bonus."""
    email = email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Alamat email belum benar.")
    if len(password) < 8:
        raise HTTPException(422, "Kata sandi minimal 8 karakter.")
    user = {
        "PartitionKey": "user",
        "RowKey": email,
        "user_id": uuid.uuid4().hex,
        "name": name.strip()[:80] or email.split("@")[0],
        "password_hash": hash_password(password),
        "created_at": now_iso(),
    }
    try:
        st.users.create_entity(user)
    except ResourceExistsError:
        raise HTTPException(409, "Email sudah dipakai. Silakan masuk.") from None
    credits.open_account(st, user["user_id"], bonus)
    return user


def find_user(st: Storage, email: str) -> dict | None:
    try:
        return st.users.get_entity("user", email.strip().lower())
    except ResourceNotFoundError:
        return None


def start_session(response: Response, user: dict) -> None:
    token = jwt.encode(
        {
            "sub": user["user_id"],
            "email": user["RowKey"],
            "name": user["name"],
            "exp": datetime.now(timezone.utc) + timedelta(days=config.SESSION_DAYS),
        },
        config.JWT_SECRET,
        algorithm="HS256",
    )
    response.set_cookie(
        COOKIE,
        token,
        max_age=config.SESSION_DAYS * 86400,
        httponly=True,
        secure=config.COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def end_session(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/")


class Session:
    def __init__(self, user_id: str, email: str, name: str):
        self.user_id = user_id
        self.email = email
        self.name = name


def current(request: Request) -> Session:
    """Dependency: wajib login. user_id selalu dari sesi, tidak pernah dari input pengguna."""
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Silakan masuk dulu.")
    try:
        data = jwt.decode(token, config.JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Sesi berakhir. Silakan masuk lagi.") from None
    return Session(data["sub"], data["email"], data["name"])


Authed = Depends(current)
