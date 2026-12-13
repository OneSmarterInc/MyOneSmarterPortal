from django.core.management.base import BaseCommand
from attendance.celebrations import daily_alerts


class Command(BaseCommand):
    help = 'Queue one celebration digest per recipient after 9 AM IST.'

    def handle(self, **options):
        daily_alerts()
