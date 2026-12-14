from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from attendance.models import PushDelivery, PushDevice
from attendance.reminders import still_due
from attendance.alert_options import options, channel
from attendance.scheduled import run_due


def preview(message):
    # Leave space for the title and Android options within Firebase's 4 KB limit.
    encoded = message.encode('utf-8')
    if len(encoded) <= 2800:
        return message
    return encoded[:2797].decode('utf-8', errors='ignore') + '…'


def deliver(messaging, report=None):
    # Single worker enforced with flock. Recheck ownership after logout, recall or account switch.
    due = PushDelivery.objects.filter(retry_at__lte=timezone.now()).order_by('pk')
    for pk in list(due.values_list('pk', flat=True)[:500]):
        job = due.select_related('notification', 'device__user__profile').filter(pk=pk).first()
        if not job:
            continue
        device, note = job.device, job.notification
        if (device.user_id != note.user_id or not device.user.is_active
                or device.access_version != device.user.profile.access_version
                or timezone.now() - note.created_at > timedelta(hours=24)):
            if report:
                report(f'Push {pk}: skipped stale or inactive registration')
            job.delete()
            continue
        settings = options(note.user_id)
        channel_id = channel(settings)
        if not channel_id or not settings.get(note.category, True):
            job.delete()
            continue
        reminder = note.attendance_key and not note.attendance_key.endswith(':auto')
        if reminder and not still_due(note):
            job.delete()
            continue
        ttl = timedelta(seconds=0) if reminder else timedelta(hours=1)
        try:
            data = {'notification_id': str(note.pk)}
            if reminder and note.category == 'checkin' and device.checkin_action:
                # Android auto-displays notification payloads in the background.
                # Only action-capable clients can render this data-only message.
                data.update(action='check_in', user_id=str(note.user_id), day=note.attendance_key[:10],
                            title=note.title, body=preview(note.message), channel=channel_id)
                notification = android_note = None
            else:
                notification = messaging.Notification(
                    title=None if note.destination == 'announcement' else note.title, body=preview(note.message))
                android_note = messaging.AndroidNotification(
                    channel_id=channel_id, sound='default' if settings.get('sound', True) else None, tag=str(note.pk))
            messaging.send(messaging.Message(
                token=device.token, notification=notification, data=data,
                android=messaging.AndroidConfig(priority='high', ttl=ttl, notification=android_note)))
        except messaging.UnregisteredError:
            if report:
                report(f'Push {pk}: unregistered device')
            PushDevice.objects.filter(pk=device.pk, token=device.token, user_id=note.user_id).delete()
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning('Push delivery %s failed: %s', pk, type(exc).__name__)
            if job.attempts < 5:
                PushDelivery.objects.filter(pk=pk).update(attempts=job.attempts + 1,
                    retry_at=timezone.now() + timedelta(minutes=2 ** job.attempts))
                continue
        else:
            if report:
                report(f'Push {pk}: accepted by Firebase')
        job.delete()


class Command(BaseCommand):
    help = 'Send queued Android alerts using Firebase Application Default Credentials.'

    def handle(self, **options):
        run_due()
        if not PushDelivery.objects.filter(retry_at__lte=timezone.now()).exists():
            return
        import firebase_admin
        from firebase_admin import messaging
        firebase_admin.initialize_app(options={'projectId': 'myonesmarterportal', 'httpTimeout': 10})
        deliver(messaging, self.stdout.write)
