import io
import warnings

from django.conf import settings
from PIL import Image, ImageOps
from rest_framework import serializers

FORMATS = ("JPEG", "PNG", "WEBP")
MAX_PIXELS = 50_000_000


def to_jpeg(upload):
    """Check the upload really is an image and return a clean JPEG without photo metadata."""
    if upload.size > settings.MAX_SCAN_BYTES:
        raise serializers.ValidationError({"image": ["The image must be under 8 MB."]})
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            image = Image.open(upload, formats=FORMATS)
            if image.width * image.height > MAX_PIXELS:
                raise serializers.ValidationError({"image": ["The image has too many pixels."]})
            image = ImageOps.exif_transpose(image).convert("RGB")
    except serializers.ValidationError:
        raise
    except Exception as exc:  # Pillow raises many types for damaged files
        raise serializers.ValidationError({"image": ["Upload a valid JPEG, PNG or WebP image."]}) from exc
    image.thumbnail((2200, 2200))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=88)
    return out.getvalue()
