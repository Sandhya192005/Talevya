import logging

from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler as drf_handler

log = logging.getLogger(__name__)


class AIError(Exception):
    """The AI provider could not produce a usable answer. The message is safe to show to users."""

    status = 502


class AIRefused(AIError):
    status = 422


class InProgress(APIException):
    status_code = 409
    default_detail = "This is already being generated."
    default_code = "in_progress"


def exception_handler(exc, context):
    if isinstance(exc, AIError):
        wrapped = APIException(str(exc), code="ai_error")
        wrapped.status_code = exc.status
        exc = wrapped
    response = drf_handler(exc, context)
    if response is not None and isinstance(exc, InProgress):
        response.data["code"] = "in_progress"
    return response
