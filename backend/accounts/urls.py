from django.urls import path

from accounts import views

urlpatterns = [
    path("me/", views.MeView.as_view()),
    path("register/", views.RegisterView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("logout/", views.LogoutView.as_view()),
    path("profile/", views.ProfileView.as_view()),
    path("password/", views.PasswordView.as_view()),
]
