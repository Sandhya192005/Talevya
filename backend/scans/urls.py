from django.urls import path

from scans import views

urlpatterns = [
    path("scans/", views.ScanList.as_view()),
    path("scans/<int:pk>/", views.ScanDetail.as_view()),
]
