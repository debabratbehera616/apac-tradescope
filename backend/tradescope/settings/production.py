"""
APAC TradeScope — production settings.

All secrets and environment-specific values MUST be supplied via environment
variables.  This module raises ImproperlyConfigured explicitly rather than
silently using insecure defaults.

Required environment variables:
    DJANGO_SECRET_KEY       — cryptographically strong secret key
    DJANGO_ALLOWED_HOSTS    — comma-separated list of valid hostnames
    DATABASE_URL            — PostgreSQL DSN (postgres://user:pass@host/db)

Optional environment variables:
    DJANGO_SECURE_HSTS_SECONDS  — HSTS max-age in seconds (default: 31536000)
    STATIC_ROOT                 — filesystem path for collected static files
"""

import urllib.parse

from decouple import config

from .base import *  # noqa: F401, F403
from .base import BASE_DIR

# ---------------------------------------------------------------------------
# Security
# ---------------------------------------------------------------------------

DEBUG = False

ALLOWED_HOSTS = config(
    "DJANGO_ALLOWED_HOSTS",
    cast=lambda v: [h.strip() for h in v.split(",")],
)

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

_database_url = config("DATABASE_URL")

if _database_url.startswith("postgres"):
    _parsed = urllib.parse.urlparse(_database_url)
    DATABASES = {
        "default": {
            # Switch to 'django.contrib.gis.db.backends.postgis' and add
            # 'django.contrib.gis' to INSTALLED_APPS when PostGIS is enabled.
            "ENGINE": "django.db.backends.postgresql",
            "NAME": _parsed.path.lstrip("/"),
            "USER": _parsed.username or "",
            "PASSWORD": _parsed.password or "",
            "HOST": _parsed.hostname or "localhost",
            "PORT": str(_parsed.port or 5432),
            "CONN_MAX_AGE": 60,
            "OPTIONS": {
                "connect_timeout": 10,
            },
        }
    }
else:
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured(
        "DATABASE_URL must be a PostgreSQL DSN in production. "
        "SQLite is not supported in production."
    )

# ---------------------------------------------------------------------------
# HTTPS and security headers
# ---------------------------------------------------------------------------

SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

SECURE_HSTS_SECONDS = config("DJANGO_SECURE_HSTS_SECONDS", default=31536000, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_SECURE = True
CSRF_COOKIE_HTTPONLY = True

SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_BROWSER_XSS_FILTER = True
X_FRAME_OPTIONS = "DENY"

# ---------------------------------------------------------------------------
# Static files
# ---------------------------------------------------------------------------

STATIC_ROOT = config("STATIC_ROOT", default=str(BASE_DIR / "staticfiles"))

# ---------------------------------------------------------------------------
# Cache
# ---------------------------------------------------------------------------

# Redis cache will be configured when Celery is wired up (a later milestone).
# Until then, use the database cache as a safe default.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------

# Email backend will be configured when outbound email is needed.
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {module} {process:d} {thread:d} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        "django.security": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
    },
}
