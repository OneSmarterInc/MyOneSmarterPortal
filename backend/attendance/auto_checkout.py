"""Server-side attendance cutoff, independent of an employee's browser."""
from datetime import time

from .attendance_time import current_ist
from .models import Attendance


CHECKOUT_CUTOFF = time(21)


def auto_checkout(now=None):
    now = now or current_ist()
    if now.time() < CHECKOUT_CUTOFF:
        return 0
    # Only today's valid, open attendance: never rewrite historical records,
    # rejected check-ins, or an existing manual/admin checkout. The conditional
    # UPDATE is atomic and safe to repeat or race with a locked manual punch.
    return Attendance.objects.filter(
        date=now.date(), check_in__lte=CHECKOUT_CUTOFF,
        check_out__isnull=True,
    ).exclude(status='Absent').update(check_out=CHECKOUT_CUTOFF, status='Pending')


def checkout_time(now, record):
    if record.date == now.date() and record.check_in and record.check_in <= CHECKOUT_CUTOFF:
        return min(now.time().replace(microsecond=0), CHECKOUT_CUTOFF)
    return now.time().replace(microsecond=0)
