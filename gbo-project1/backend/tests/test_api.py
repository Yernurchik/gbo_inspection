import pytest


@pytest.mark.asyncio
async def test_health_endpoint(client):
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "path",
    [
        "/docs",
        "/redoc",
        "/openapi.json",
    ],
)
async def test_api_documentation_is_disabled(client, path):
    response = await client.get(path)

    assert response.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "path",
    [
        "/api/branches",
        "/api/state",
    ],
)
async def test_protected_endpoints_require_authentication(client, path):
    response = await client.get(path)

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_security_headers(client):
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == (
        "strict-origin-when-cross-origin"
    )
    assert "frame-ancestors 'none'" in response.headers["content-security-policy"]
    assert "camera=()" in response.headers["permissions-policy"]
