from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from ai.errors import AIRefused
from ai.jobs import run_once
from ai.providers import get_provider
from ai.requests import AIThrottle, request_id
from scans.images import to_jpeg
from scans.models import Scan


class ScanSerializer(serializers.ModelSerializer):
    title = serializers.CharField(max_length=120)
    text = serializers.CharField(max_length=settings.MAX_SOURCE_CHARS)

    class Meta:
        model = Scan
        fields = ["id", "title", "text", "concepts", "created_at"]
        read_only_fields = ["concepts"]


class UploadSerializer(serializers.Serializer):
    image = serializers.FileField()


class ScanList(APIView):
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [AIThrottle]

    def get(self, request):
        return Response(ScanSerializer(Scan.objects.filter(user=request.user)[:50], many=True).data)

    def post(self, request):
        rid = request_id(request)
        s = UploadSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        jpeg = to_jpeg(s.validated_data["image"])

        def save(page):
            if not page.readable or not page.text.strip():
                raise AIRefused("No readable text was found. Try a sharper, well-lit photo.")
            if len(page.text) > settings.MAX_SOURCE_CHARS:
                raise AIRefused("That is too much text for one scan. Crop to one page or paragraph.")
            scan = Scan.objects.create(
                user=request.user,
                title=page.title.strip()[:120] or "Scanned page",
                text=page.text.strip(),
                concepts=page.concepts,
            )
            return ScanSerializer(scan).data

        result = run_once(request.user, f"scan:{rid}", lambda: get_provider().read_image(jpeg), save)
        return Response(result, status=201)


class ScanDetail(APIView):
    def get(self, request, pk):
        return Response(ScanSerializer(get_object_or_404(Scan, pk=pk, user=request.user)).data)

    def patch(self, request, pk):
        scan = get_object_or_404(Scan, pk=pk, user=request.user)
        s = ScanSerializer(scan, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)
