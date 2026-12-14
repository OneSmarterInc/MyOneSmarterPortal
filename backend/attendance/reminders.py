from datetime import time
from django.db import transaction
from .alert_options import options
from .attendance_time import current_ist
from .models import Attendance, CompanySchedule, LeaveRequest, Notification, UserProfile
from .push import enqueue


@transaction.atomic
def alert(uid, day, kind, title, message):
    category = 'auto' if kind == 'auto' else 'check'+kind.split('-')[0]
    if not options(uid).get(category, True):
        return 0
    note, created = Notification.objects.get_or_create(
        attendance_key=f'{day}:{uid}:{kind}',
        defaults=dict(category=category, user_id=uid, title=title, message=message, destination='dashboard'))
    if created:
        enqueue([note])
    return int(created)


def slots(now):
    day = now.date()
    plan = CompanySchedule.objects.filter(date=day).first()
    if (plan and plan.day_type == 'Holiday') or (not plan and day.weekday() == 6):
        return
    start = (plan and plan.start_time) or time(13)
    end = min((plan and plan.end_time) or time(21), time(21))
    for action, target in [('in', start), ('out', end)]:
        delta = (now.hour-target.hour)*60 + now.minute-target.minute
        for phase, offset in [('before', -15), ('after', 15)]:
            # Allow a delayed cron tick, but never replay old alerts.
            if offset <= delta < offset + 5 and now.time() < time(21):
                if action == 'in' and now.time() >= end:
                    continue
                yield action+'-'+phase, target


def eligible(day, kind):
    staff = UserProfile.objects.filter(user__is_active=True, role__in=['employee', 'intern']).exclude(
        joining_date__gt=day)
    away = LeaveRequest.objects.filter(status='Approved', start_date__lte=day, end_date__gte=day
        ).exclude(request_type__iexact='Work From Home').exclude(request_type__icontains='half-day')
    staff = staff.exclude(user_id__in=away.values('user_id'))
    records = Attendance.objects.filter(date=day)
    if kind.startswith('in-'):
        return staff.exclude(user_id__in=records.exclude(status='Rejected', check_in__isnull=True).values('user_id'))
    active = records.filter(check_in__isnull=False, check_out__isnull=True).exclude(status='Absent')
    return staff.filter(user_id__in=active.values('user_id')).exclude(
        user_id__in=records.filter(check_out__isnull=False).values('user_id'))


def still_due(note, now=None):
    now = now or current_ist()
    day, _, kind = note.attendance_key.split(':')
    return (day == str(now.date()) and kind in dict(slots(now))
            and eligible(now.date(), kind).filter(user_id=note.user_id).exists())


def reminders(now=None):
    now = now or current_ist()
    count = 0
    for kind, target in slots(now):
        action, phase = kind.split('-')
        label = target.strftime('%I:%M %p IST').lstrip('0')
        message = (f'Remember to check {action} at {label}.' if phase == 'before' else
                   f'Your {label} check-{action} is missing. Please check {action} now.')
        for uid in eligible(now.date(), kind).values_list('user_id', flat=True):
            count += alert(uid, now.date(), kind, f'Check-{action} reminder', message)
    return count
