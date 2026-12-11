import hashlib
import uuid

from app.core.config import settings
from app.core.redis_client import redis_client


LOGIN_RATE_LIMIT_SCRIPT = """
local key = KEYS[1]
local window_ms = tonumber(ARGV[1])
local max_attempts = tonumber(ARGV[2])
local member = ARGV[3]

local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000
    + math.floor(tonumber(time[2]) / 1000)

redis.call(
    'ZREMRANGEBYSCORE',
    key,
    '-inf',
    now - window_ms
)

local count = redis.call('ZCARD', key)

if count >= max_attempts then
    local oldest = redis.call(
        'ZRANGE',
        key,
        0,
        0,
        'WITHSCORES'
    )

    local retry_after = math.ceil(
        (tonumber(oldest[2]) + window_ms - now) / 1000
    )

    redis.call('PEXPIRE', key, window_ms)

    return {0, math.max(retry_after, 1)}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window_ms)

return {1, 0}
"""


class LoginRateLimiter:
    def __init__(
        self,
        max_attempts: int,
        window_seconds: int,
    ) -> None:
        self.max_attempts = max_attempts
        self.window_ms = window_seconds * 1000

    async def check(self, client_ip: str) -> tuple[bool, int]:
        ip_hash = hashlib.sha256(
            client_ip.encode("utf-8")
        ).hexdigest()

        key = f"gbo:rate-limit:login:{ip_hash}"

        result = await redis_client.eval(
            LOGIN_RATE_LIMIT_SCRIPT,
            1,
            key,
            self.window_ms,
            self.max_attempts,
            uuid.uuid4().hex,
        )

        return bool(int(result[0])), int(result[1])


login_rate_limiter = LoginRateLimiter(
    max_attempts=settings.LOGIN_MAX_ATTEMPTS,
    window_seconds=settings.LOGIN_WINDOW_SECONDS,
)
