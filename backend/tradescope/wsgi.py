"""
APAC TradeScope — WSGI configuration.

Exposes the WSGI callable as a module-level variable named ``application``.
Used by gunicorn in production: `gunicorn tradescope.wsgi`.
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tradescope.settings.production")

application = get_wsgi_application()
