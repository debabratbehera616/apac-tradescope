"""
Core application views.

Health check endpoint only.  This view intentionally exposes no secrets,
environment variables, database credentials, or internal exception details.
"""

from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response


@api_view(["GET"])
def health(request: Request) -> Response:
    """
    GET /api/v1/health/

    Returns a small JSON response confirming that the Django application is
    running and able to serve requests.

    Response body:
        {
            "status": "ok",
            "service": "apac-tradescope-api"
        }

    HTTP 200 on success.  No authentication required.
    """
    return Response(
        {
            "status": "ok",
            "service": "apac-tradescope-api",
        }
    )
