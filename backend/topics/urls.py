from django.urls import path

from topics import views

urlpatterns = [
    path("topics/", views.TopicList.as_view()),
    path("topics/<int:pk>/", views.TopicDetail.as_view()),
    path("topics/<int:pk>/subtopics/", views.SubtopicView.as_view()),
]
