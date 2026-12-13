from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db.models import Q
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .celebrations import occurrences
from .letter_auth import LetterAuthentication
from .models import CompanySchedule, LeaveAllocation, LeaveRequest, UserProfile


def leave(user):
    if user.profile.role == 'manager':
        return ['No personal quota']
    balances = defaultdict(Decimal)
    for item in LeaveAllocation.objects.filter(user=user).exclude(leave_type='Work From Home'):
        balances[item.leave_type] += item.total_days
    for item in LeaveRequest.objects.filter(user=user, request_type__in=balances.keys()).exclude(status='Rejected'):
        days = Decimal('0.5') if 'half-day' in item.request_type.lower() else (item.end_date-item.start_date).days+1
        balances[item.request_type] -= days
    total = sum(max(value, 0) for value in balances.values())
    return [f'{total:g} days left', 'Pending leave deducted']


def holidays(today):
    plans = CompanySchedule.objects.filter(date__range=(today, today+timedelta(days=365)))
    dates = {p.date: p for p in plans}
    result = []
    for i in range(366):
        day = today+timedelta(days=i)
        plan = dates.get(day)
        if plan and plan.day_type == 'Holiday' or not plan and day.weekday() == 6:
            name = (plan.description or 'Holiday') if plan else 'Sunday'
            result.append(f'{day:%d %b}  {name[:50]}')
            if len(result) == 2:
                break
    return result or ['No holidays listed']


def birthdays(user, today):
    profiles = UserProfile.objects.filter(user__is_active=True).filter(
        Q(user=user) | Q(user__celebrations__share_birthday=True)).select_related('user')
    rows = sorted((day, p.user.first_name or p.user.username)
                  for p in profiles for kind, day, _ in occurrences(p, today) if kind == 'birthday')
    return [f'{day:%d %b}  {name[:40]}' for day, name in rows[:2]] or ['None in next 30 days']


@never_cache
@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def summary(request):
    today = current_ist().date()
    return Response(dict(day=today, leave=leave(request.user), holidays=holidays(today),
                         birthdays=birthdays(request.user, today)))
