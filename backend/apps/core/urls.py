"""
Core application URL configuration.

Mounted at /api/v1/ by the root tradescope/urls.py.
"""

from django.urls import path

from .views import health

app_name = "core"

urlpatterns = [
    path("health/", health, name="health"),
]
