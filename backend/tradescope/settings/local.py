"""
APAC TradeScope — local development settings.

Extends base settings for local development.  This module reads from a
backend/.env file (never committed — see .env.example for the template).

Do not use this module in CI or production.
"""

from decouple import config

from .base import *  # noqa: F401, F403

# ---------------------------------------------------------------------------
# Debug
# ---------------------------------------------------------------------------

DEBUG = True

ALLOWED_HOSTS = config(
    "DJANGO_ALLOWED_HOSTS",
    default="localhost,127.0.0.1",
    cast=lambda v: [h.strip() for h in v.split(",")],
)

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

# Default to SQLite for zero-config local development.  Override
# DATABASE_URL in .env to point at a local PostgreSQL instance.
_database_url = config("DATABASE_URL", default="sqlite:///db.sqlite3")

if _database_url.startswith("sqlite"):
    _db_path = _database_url.replace("sqlite:///", "")
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": _db_path if _db_path != ":memory:" else ":memory:",
        }
    }
else:
    # Basic postgres parsing — replace with dj-database-url when PostGIS
    # is wired up in a later milestone.
    import urllib.parse

    _parsed = urllib.parse.urlparse(_database_url)
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": _parsed.path.lstrip("/"),
            "USER": _parsed.username or "",
            "PASSWORD": _parsed.password or "",
            "HOST": _parsed.hostname or "localhost",
            "PORT": str(_parsed.port or 5432),
        }
    }

# ---------------------------------------------------------------------------
# Django debug toolbar (optional — install manually if wanted)
# ---------------------------------------------------------------------------

# Uncomment the lines below and add 'debug_toolbar' to INSTALLED_APPS after
# running `pip install django-debug-toolbar` locally.
#
# INSTALLED_APPS = INSTALLED_APPS + ["debug_toolbar"]
# MIDDLEWARE = ["debug_toolbar.middleware.DebugToolbarMiddleware"] + MIDDLEWARE
# INTERNAL_IPS = ["127.0.0.1"]

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------

EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
