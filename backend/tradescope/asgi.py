"""
APAC TradeScope — ASGI configuration.

Exposes the ASGI callable as a module-level variable named ``application``.
Used by ASGI servers (e.g. uvicorn, daphne) if the project switches to async.
Gunicorn with sync workers uses wsgi.py instead.
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tradescope.settings.production")

application = get_asgi_application()
