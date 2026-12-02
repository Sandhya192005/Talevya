from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from ai.errors import InProgress
from ai.models import GenerationJob

# Longer than the slowest request (gunicorn stops a worker at 180s), so a live job is never taken over.
STALE_AFTER = timedelta(minutes=10)


def run_once(user, key, call, save):
    """Run `call()` (the AI request) then `save(output)` at most once per key; repeats get the stored result.

    `call` runs outside any transaction so the database is not held while waiting for the AI.
    """
    now = timezone.now()
    try:
        with transaction.atomic():
            job = GenerationJob.objects.create(user=user, key=key, started_at=now)
    except IntegrityError:
        job = GenerationJob.objects.get(user=user, key=key)
        if job.status == GenerationJob.Status.DONE:
            return job.result
        retryable = Q(status="failed") | Q(status="pending", started_at__lt=now - STALE_AFTER)
        claimed = GenerationJob.objects.filter(retryable, pk=job.pk).update(status="pending", started_at=now)
        if not claimed:
            raise InProgress() from None
    try:
        output = call()
        with transaction.atomic():
            result = save(output)
            GenerationJob.objects.filter(pk=job.pk).update(status="done", result=result)
    except BaseException:
        GenerationJob.objects.filter(pk=job.pk).update(status="failed")
        raise
    return result
