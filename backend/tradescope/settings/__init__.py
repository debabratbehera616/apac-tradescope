# Settings package — select a module via DJANGO_SETTINGS_MODULE.
#
# Available modules:
#   tradescope.settings.local       — local development (DEBUG on, SQLite or local PG)
#   tradescope.settings.ci          — deterministic CI (SQLite in-memory, no secrets)
#   tradescope.settings.production  — production (strict security; requires env vars)
