from rest_framework import serializers
from rest_framework.throttling import ScopedRateThrottle


class AIThrottle(ScopedRateThrottle):
    """Limits only the requests that can cost money."""

    def allow_request(self, request, view):
        if request.method != "POST":
            return True
        view.throttle_scope = "ai"
        return super().allow_request(request, view)


class RequestIdSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()


def request_id(request):
    s = RequestIdSerializer(data={"request_id": request.data.get("request_id")})
    s.is_valid(raise_exception=True)
    return str(s.validated_data["request_id"])
