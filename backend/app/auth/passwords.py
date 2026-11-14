"""Argon2id password hashing and password policy."""

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from zxcvbn import zxcvbn

PASSWORD_HASHER = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=1)
_DUMMY_HASH = PASSWORD_HASHER.hash("not-a-real-user-password-never-use")

def hash_password(password: str) -> str:
    return PASSWORD_HASHER.hash(password)


def password_hash_needs_upgrade(password_hash: str) -> bool:
    return PASSWORD_HASHER.check_needs_rehash(password_hash)


def verify_password(password_hash: str | None, password: str) -> bool:
    value = password_hash or _DUMMY_HASH
    try:
        return PASSWORD_HASHER.verify(value, password) and password_hash is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_problem(password: str) -> str | None:
    if len(password) < 12:
        return "Password must be at least 12 characters long."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    if zxcvbn(password)["score"] < 2:
        return "Choose a password that is not commonly used or known to be compromised."
    return None
