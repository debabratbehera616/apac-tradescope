"""
APAC TradeScope — root URL configuration.

All API endpoints are versioned under /api/v1/.
A later milestone will add trade, economies, and ingestion URL includes here.
"""

from django.urls import include, path

urlpatterns = [
    path("api/v1/", include("apps.core.urls")),
]
