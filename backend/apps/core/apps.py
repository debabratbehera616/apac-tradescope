"""AppConfig for the core application."""

from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Core application: health check and shared infrastructure."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    label = "core"
    verbose_name = "Core"
