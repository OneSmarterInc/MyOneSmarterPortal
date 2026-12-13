from django.core.management.base import BaseCommand

from attendance.auto_checkout import auto_checkout
from attendance.reminders import reminders


class Command(BaseCommand):
    help = 'Close today\'s open attendance at 9 PM Asia/Kolkata; safe to run every minute.'

    def handle(self, *args, **options):
        count = auto_checkout()
        reminders()
        if count:
            self.stdout.write(f'Automatically checked out {count} attendance record(s) at 21:00 IST.')
