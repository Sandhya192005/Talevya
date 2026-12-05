from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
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

from accounts.models import Profile


def user_data(user):
    color = Profile.objects.filter(user=user).values_list("color", flat=True).first()
    return {"id": user.id, "email": user.email, "name": user.first_name, "color": color or COLORS[0]}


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


COLORS = ["#0f766e", "#5b47e0", "#2563eb", "#db2777", "#ea580c", "#0f172a"]
# Colours offered before the teal theme; profiles that saved one can still save.
OLD_COLORS = ["#0d9488", "#1e1b4b"]


class ProfileSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    role = serializers.CharField(max_length=80, allow_blank=True, required=False)
    level = serializers.ChoiceField(choices=[c for c, _ in Profile.LEVELS], required=False)
    goal = serializers.CharField(max_length=160, allow_blank=True, required=False)
    bio = serializers.CharField(max_length=400, allow_blank=True, required=False)
    interests = serializers.ListField(
        child=serializers.CharField(max_length=40, allow_blank=True), max_length=12, required=False
    )
    color = serializers.ChoiceField(choices=COLORS + OLD_COLORS, required=False)

    def validate_interests(self, value):
        # Keep the learner's order, drop repeats however they are typed.
        seen, kept = set(), []
        for item in (v.strip() for v in value):
            if item and item.lower() not in seen:
                seen.add(item.lower())
                kept.append(item)
        return kept


def profile_data(user):
    p, _ = Profile.objects.get_or_create(user=user)
    return {
        "name": user.first_name,
        "email": user.email,
        "joined": user.date_joined.date().isoformat(),
        "role": p.role,
        "level": p.level,
        "goal": p.goal,
        "bio": p.bio,
        "interests": p.interests,
        "color": p.color,
        "colors": COLORS,
    }


class ProfileView(APIView):
    def get(self, request):
        return Response(profile_data(request.user))

    def patch(self, request):
        s = ProfileSerializer(data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        d = dict(s.validated_data)
        user = request.user
        if "name" in d:
            user.first_name = d.pop("name").strip()
            user.save(update_fields=["first_name"])
        if d:
            Profile.objects.update_or_create(user=user, defaults=d)
        return Response(profile_data(user))


class PasswordSerializer(serializers.Serializer):
    current = serializers.CharField(max_length=128, trim_whitespace=False)
    new = serializers.CharField(max_length=128, trim_whitespace=False)


class PasswordView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        s = PasswordSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(s.validated_data["current"]):
            raise serializers.ValidationError({"current": ["Your current password is not right."]})
        try:
            validate_password(s.validated_data["new"], user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new": exc.messages}) from exc
        user.set_password(s.validated_data["new"])
        user.save(update_fields=["password"])
        # Stay signed in on this device after the change.
        update_session_auth_hash(request, user)
        return Response(status=204)
