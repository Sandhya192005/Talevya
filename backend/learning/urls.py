from django.urls import path

from learning import views

urlpatterns = [
    path("characters/", views.CharacterList.as_view()),
    path("progress/", views.ProgressView.as_view()),
    path("sessions/", views.SessionList.as_view()),
    path("sessions/<int:pk>/", views.SessionDetail.as_view()),
    path("sessions/<int:pk>/lessons/<str:mode>/", views.LessonView.as_view()),
    path("sessions/<int:pk>/ask/", views.AskView.as_view()),
    path("sessions/<int:pk>/simplify/", views.SimplifyView.as_view()),
    path("sessions/<int:pk>/diagram/", views.DiagramView.as_view()),
    path("sessions/<int:pk>/diagram/revise/", views.ReviseView.as_view()),
    path("sessions/<int:pk>/pictures/<int:scene>/<int:line>/", views.PictureView.as_view()),
]
