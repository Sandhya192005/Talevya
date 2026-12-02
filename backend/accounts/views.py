from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView


def user_data(user):
    return {"id": user.id, "email": user.email, "name": user.first_name}


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    # The address doubles as Django's username, which holds 150 characters.
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate_email(self, value):
        return value.lower()

    def validate(self, data):
        user = User(username=data["email"], email=data["email"], first_name=data["name"])
        try:
            validate_password(data["password"], user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return data


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(max_length=128, trim_whitespace=False)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"user": user_data(request.user) if request.user.is_authenticated else None})


# DRF only checks CSRF for signed-in users, so the sign-in endpoints ask for it explicitly.
@method_decorator(csrf_protect, name="dispatch")
class PublicAuthView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterView(PublicAuthView):
    def post(self, request):
        s = RegisterSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            with transaction.atomic():
                user = User.objects.create_user(d["email"], d["email"], d["password"], first_name=d["name"])
        except IntegrityError as exc:
            raise serializers.ValidationError({"email": ["An account with this email exists."]}) from exc
        login(request, user)
        return Response({"user": user_data(user)}, status=201)


class LoginView(PublicAuthView):
    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = authenticate(
            request, username=s.validated_data["email"].lower(), password=s.validated_data["password"]
        )
        if user is None:
            raise serializers.ValidationError({"detail": "Wrong email or password."})
        login(request, user)
        return Response({"user": user_data(user)})


class LogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response(status=204)
