from django.urls import include, path

from config.health import health

urlpatterns = [
    path("api/health/", health),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("topics.urls")),
    path("api/", include("learning.urls")),
    path("api/", include("scans.urls")),
]
