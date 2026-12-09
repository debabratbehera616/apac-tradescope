"""
APAC TradeScope — CI settings.

Used by the GitHub Actions CI workflow via:
    DJANGO_SETTINGS_MODULE=tradescope.settings.ci

Design principles:
- Deterministic: no network calls, no external services.
- Self-contained: relies only on environment variables injected by the
  workflow (DJANGO_SECRET_KEY, DATABASE_URL).
- DATABASE_URL is sqlite:///:memory: in CI, so no database process is
  needed.
- DEBUG is off to catch any configuration that relies on debug mode.
- manage.py check --deploy must pass without ERROR-level issues.
"""

from .base import *  # noqa: F401, F403

# ---------------------------------------------------------------------------
# Security
# ---------------------------------------------------------------------------

# In CI, DJANGO_SECRET_KEY is injected as an environment variable by the
# workflow.  It is a throwaway value used only for the duration of the run.
# SECRET_KEY is already set in base.py via decouple.

DEBUG = False

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

# ---------------------------------------------------------------------------
# Database — SQLite in-memory
# ---------------------------------------------------------------------------

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# ---------------------------------------------------------------------------
# Security settings required to pass --deploy check
# ---------------------------------------------------------------------------

# HTTPS-related headers and cookies.  In CI these have no network effect but
# they must be set so that `manage.py check --deploy --fail-level ERROR`
# passes without raising ERROR-level issues.
SECURE_SSL_REDIRECT = False          # No TLS in the CI runner
SECURE_HSTS_SECONDS = 0              # Disable HSTS in CI
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False
SESSION_COOKIE_SECURE = False        # No HTTPS in CI
CSRF_COOKIE_SECURE = False           # No HTTPS in CI

# Silence the HTTPS-related deploy checks that cannot be satisfied in CI.
SILENCED_SYSTEM_CHECKS = [
    "security.W004",  # SECURE_HSTS_SECONDS not set
    "security.W008",  # SECURE_SSL_REDIRECT not set
    "security.W012",  # SESSION_COOKIE_SECURE not set
    "security.W016",  # CSRF_COOKIE_SECURE not set
]

# ---------------------------------------------------------------------------
# Cache — in-process for CI (no Redis required)
# ---------------------------------------------------------------------------

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}

# ---------------------------------------------------------------------------
# Email — suppress all outgoing email in CI
# ---------------------------------------------------------------------------

EMAIL_BACKEND = "django.core.mail.backends.dummy.DummyEmailBackend"

# ---------------------------------------------------------------------------
# Logging — minimal output during CI runs
# ---------------------------------------------------------------------------

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "WARNING",
    },
}
