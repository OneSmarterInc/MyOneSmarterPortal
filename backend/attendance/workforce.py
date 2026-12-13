import json
import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import User
from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .letter_auth import LetterAuthentication
from .models import AndroidInstallation, Attendance, LeaveRequest
from .notifications import ManagerOnly
from .wfh import WFH_TYPES


def latest():
    try:
        data = json.loads((Path(settings.MEDIA_ROOT) / 'android-updates/latest.json').read_text())
        code, name = data['versionCode'], data['versionName']
        if type(code) is int and code > 0 and re.fullmatch(r'[A-Za-z0-9._-]{1,32}', name):
            return {'code': code, 'version': name}
    except (OSError, TypeError, ValueError, KeyError):
        pass
    return None


def people(roles):
    return User.objects.filter(is_active=True, profile__role__in=roles).select_related(
        'profile').order_by('first_name', 'last_name', 'username')


def identity(user):
    return {'id': user.pk, 'name': user.get_full_name().strip() or user.username,
            'role': user.profile.role, 'employee': user.profile.employee_id}


def punch(record):
    return {'start': record.check_in if record else None, 'end': record.check_out if record else None,
            'approval': record.status if record else None}


@never_cache
@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
def live(request):
    now = current_ist()
    day = now.date()
    attendance = {r.user_id: r for r in Attendance.objects.filter(date=day).order_by('pk')}
    remote, away = set(), set()
    for uid, kind in LeaveRequest.objects.filter(status='Approved', start_date__lte=day,
                                                 end_date__gte=day).values_list('user_id', 'request_type'):
        (remote if kind in WFH_TYPES else away).add(uid)
    rows = []
    for user in people(['employee', 'intern']).exclude(is_superuser=True):
        record = attendance.get(user.pk)
        if record and record.check_in and record.status != 'Absent':
            state = 'Checked out' if record.check_out else 'Checked in'
        elif user.pk in away:
            state = 'On leave'
        elif record and record.status == 'Absent':
            state = 'Absent'
        else:
            state = 'No check-in'
        rows.append({**identity(user), **punch(record), 'state': state, 'remote': user.pk in remote})
    return Response({'now': now.isoformat(), 'rows': rows})


@never_cache
@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def today(request):
    now = current_ist()
    row = Attendance.objects.filter(date=now.date(), user=request.user).order_by('-pk').first()
    return Response({'now': now.isoformat(), **punch(row)})


class Installation(serializers.Serializer):
    installation = serializers.UUIDField()
    code = serializers.IntegerField(min_value=1, max_value=2147483647)
    version = serializers.RegexField(r'^[A-Za-z0-9._-]{1,32}$', max_length=32)


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def report(request):
    form = Installation(data=request.data)
    form.is_valid(raise_exception=True)
    values = form.validated_data
    AndroidInstallation.objects.update_or_create(
        installation=values['installation'],
        defaults={'user': request.user, 'code': values['code'], 'version': values['version']})
    return Response(status=204)


@never_cache
@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def release(request):
    return Response({'latest': latest()})


@never_cache
@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
def versions(request):
    rows = []
    for user in people(['employee', 'intern', 'manager']).prefetch_related('android_installations'):
        devices = sorted(user.android_installations.all(), key=lambda d: d.last_seen, reverse=True)
        for index, device in enumerate(devices or [None]):
            rows.append({**identity(user), 'device': index + 1 if device else None,
                         'code': device.code if device else None,
                         'version': device.version if device else None,
                         'seen': device.last_seen if device else None})
    return Response({'now': current_ist().isoformat(), 'latest': latest(), 'rows': rows})
