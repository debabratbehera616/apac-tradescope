"""
Root conftest for the backend test suite.

pytest-django requires that tests which touch the database are marked with
@pytest.mark.django_db.  The health endpoint tests do not access the
database, so no database marker is needed there.

This file exists to make the backend/ directory a pytest root and to provide
shared fixtures for future test modules.
"""
