
import hashlib
import hmac
import secrets


def password_hash(password: str) -> str:
    """Создать хеш, совместимый с Node.js crypto.scrypt."""

    salt = secrets.token_bytes(16).hex()

    key = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=2**14,
        r=8,
        p=1,
        dklen=64,
        maxmem=64 * 1024 * 1024,
    )

    return f"{salt}:{key.hex()}"


def password_matches(password: str, stored: str) -> bool:
    """Проверить пароль в формате старой системы."""

    try:
        salt, expected_hex = stored.split(":", 1)

        if not salt or len(salt) != 32:
            return False

        expected = bytes.fromhex(expected_hex)

        if len(expected) != 64:
            return False

        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=2**14,
            r=8,
            p=1,
            dklen=64,
            maxmem=64 * 1024 * 1024,
        )

        return hmac.compare_digest(actual, expected)

    except (ValueError, TypeError):
        return False
