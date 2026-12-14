import logging
import os
from datetime import timedelta
from functools import lru_cache

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .letter_auth import LetterAuthentication
from .alert_options import channel
from .models import PushDevice

logger = logging.getLogger(__name__)


class DeviceInput(serializers.Serializer):
    checkin_action = serializers.BooleanField(default=False)
    token = serializers.RegexField(r"^[A-Za-z0-9:_-]+$", max_length=512)


@api_view(["POST", "DELETE"])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def device(request, capacitor=False):
    form = DeviceInput(data=request.data)
    form.is_valid(raise_exception=True)
    token = form.validated_data["token"]
    if request.method == "DELETE":
        PushDevice.objects.filter(user=request.user, token=token).delete()
    else:
        with transaction.atomic():
            version = request.user.profile.access_version if capacitor else None
            registered, _ = PushDevice.objects.update_or_create(
                token=token, defaults={"user": request.user, "access_version": version,
                                      "checkin_action": capacitor and form.validated_data["checkin_action"]})
            if capacitor:
                registered.pushdelivery_set.exclude(notification__user=request.user).delete()
            else:
                registered.pushdelivery_set.all().delete()
    return Response(status=204)


@lru_cache(maxsize=1)
def firebase_app(project_id):
    import firebase_admin

    return firebase_admin.initialize_app(
        options={"projectId": project_id, "httpTimeout": 8},
        name="portal-push",
    )


def send_after_commit(key, title, body, user_id=None):
    project_id = os.environ.get("PORTAL_FCM_PROJECT_ID")
    if not project_id:
        return
    transaction.on_commit(lambda: deliver(project_id, key, title, body, user_id))


def deliver(project_id, key, title, body, user_id):
    try:
        from firebase_admin import messaging

        devices = PushDevice.objects.filter(
            user__is_active=True,
            updated_at__gte=timezone.now() - timedelta(days=30),
        )
        if user_id is not None:
            devices = devices.filter(user_id=user_id, access_version__isnull=True)
        batch = []
        for device in devices.select_related('user__alert_preferences').iterator(chunk_size=100):
            settings = getattr(getattr(device.user, 'alert_preferences', None), 'options', {})
            channel_id = channel(settings)
            if not channel_id or (key.startswith('calendar-event-') and not settings.get('holidays', True)):
                continue
            if device.access_version is not None:
                if device.access_version != device.user.profile.access_version:
                    continue
                batch.append(messaging.Message(
                    token=device.token, data={"id": key, "user_id": str(device.user_id)},
                    notification=messaging.Notification(title=title[:160], body=body[:440]),
                    android=messaging.AndroidConfig(priority="high", notification=messaging.AndroidNotification(channel_id=channel_id))))
                if len(batch) == 100:
                    send_batch(messaging, project_id, batch)
                    batch = []
                continue
            batch.append(messaging.Message(
                token=device.token,
                data={"id": key, "user_id": str(device.user_id), "title": title[:160], "body": body[:440]},
                android=messaging.AndroidConfig(priority="high", ttl=timedelta(hours=24)),
            ))
            if len(batch) == 100:
                send_batch(messaging, project_id, batch)
                batch = []
        if batch:
            send_batch(messaging, project_id, batch)
    except Exception as error:
        logger.warning("Portal push delivery failed (%s)", type(error).__name__)


def send_batch(messaging, project_id, batch):
    result = messaging.send_each(batch, app=firebase_app(project_id))
    for message, response in zip(batch, result.responses):
        if isinstance(response.exception, messaging.UnregisteredError):
            PushDevice.objects.filter(token=message.token, user_id=message.data["user_id"]).delete()
        elif not response.success:
            logger.warning("Portal push message failed (%s)", type(response.exception).__name__)

def publish_calendar_announcement(**fields):
    from .models import CalendarAnnouncement

    item = CalendarAnnouncement.objects.create(**fields)
    day = CalendarAnnouncement._meta.get_field("date").to_python(item.date)
    if day >= timezone.localdate():
        title = {
            "Holiday": "Company holiday",
            "Cancelled": "Company schedule change",
        }.get(item.day_type, "Company half-day")
        body = f"{item.date} · {item.description}" if item.description else str(item.date)
        send_after_commit(f"calendar-event-{item.pk}", title, body)
    return item


def enqueue(rows):
    from .models import PushDelivery
    by_user = {n.user_id: n for n in rows}
    now = timezone.now()
    devices = PushDevice.objects.filter(user_id__in=by_user, access_version__isnull=False)
    PushDelivery.objects.bulk_create([
        PushDelivery(device_id=pk, notification=by_user[uid], retry_at=now)
        for pk, uid in devices.values_list('pk', 'user_id')
    ])
