"""
Tests for GET /api/v1/health/

Verifies:
- The endpoint returns HTTP 200.
- The response body is valid JSON.
- The expected "status" field is present and equals "ok".
- The "service" field is present and identifies this service.
- No secrets, credentials, or internal details are exposed.
"""

import json

import pytest
from django.test import Client
from django.urls import reverse

HEALTH_URL = "/api/v1/health/"


@pytest.fixture
def client() -> Client:
    """Standard Django test client."""
    return Client()


class TestHealthEndpoint:
    """Health check endpoint contract tests."""

    def test_returns_http_200(self, client: Client) -> None:
        """GET /api/v1/health/ must return 200 OK."""
        response = client.get(HEALTH_URL)
        assert response.status_code == 200

    def test_response_is_json(self, client: Client) -> None:
        """Response Content-Type must be application/json."""
        response = client.get(HEALTH_URL)
        content_type = response.get("Content-Type", "")
        assert "application/json" in content_type

    def test_response_body_is_valid_json(self, client: Client) -> None:
        """Response body must be parseable as JSON."""
        response = client.get(HEALTH_URL)
        # json.loads raises ValueError if body is not valid JSON.
        data = json.loads(response.content)
        assert isinstance(data, dict)

    def test_status_field_is_ok(self, client: Client) -> None:
        """Response body must contain {"status": "ok"}."""
        response = client.get(HEALTH_URL)
        data = json.loads(response.content)
        assert "status" in data
        assert data["status"] == "ok"

    def test_service_field_is_present(self, client: Client) -> None:
        """Response body must contain the service identifier."""
        response = client.get(HEALTH_URL)
        data = json.loads(response.content)
        assert "service" in data
        assert data["service"] == "apac-tradescope-api"

    def test_response_does_not_expose_secrets(self, client: Client) -> None:
        """Response body must not contain any sensitive key names."""
        response = client.get(HEALTH_URL)
        body = response.content.decode()
        sensitive_keys = [
            "secret",
            "password",
            "credential",
            "api_key",
            "database",
            "token",
        ]
        for key in sensitive_keys:
            assert key not in body.lower(), (
                f"Response body unexpectedly contains '{key}'"
            )

    def test_post_method_not_allowed(self, client: Client) -> None:
        """POST to /api/v1/health/ must return 405 Method Not Allowed."""
        response = client.post(HEALTH_URL, data={}, content_type="application/json")
        assert response.status_code == 405

    def test_url_resolves_via_reverse(self) -> None:
        """The health URL must be reachable via Django's URL reversal."""
        url = reverse("core:health")
        assert url == HEALTH_URL
