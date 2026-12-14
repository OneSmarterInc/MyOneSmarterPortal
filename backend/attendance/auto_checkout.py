"""Server-side attendance cutoff, independent of an employee's browser."""
from datetime import time

from .attendance_time import current_ist, IST
from .models import Attendance
from django.db import transaction
from .reminders import alert


CHECKOUT_CUTOFF = time(21)


@transaction.atomic
def auto_checkout(now=None):
    now = now or current_ist()
    if now.time() < CHECKOUT_CUTOFF:
        return 0
    cutoff = now.replace(hour=21, minute=0, second=0, microsecond=0, tzinfo=IST)
    pending = Attendance.objects.filter(
        date=now.date(), check_in__lte=CHECKOUT_CUTOFF,
        check_out__isnull=True,
    ).exclude(status='Absent').exclude(
        status='Rejected', rejected_at__gte=cutoff)
    # Never immediately resubmit a checkout rejected after the cutoff.
    count = 0
    for pk, uid in pending.select_for_update().order_by('pk').values_list('pk', 'user_id'):
        if pending.filter(pk=pk).update(check_out=CHECKOUT_CUTOFF, status='Pending', rejected_at=None):
            count += 1
            alert(uid, now.date(), 'auto', 'Automatic checkout',
                  'You were automatically checked out at 9:00 PM IST.')
    return count


def checkout_time(now, record):
    if record.date == now.date() and record.check_in and record.check_in <= CHECKOUT_CUTOFF:
        return min(now.time().replace(microsecond=0), CHECKOUT_CUTOFF)
    return now.time().replace(microsecond=0)
