from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .letter_auth import LetterAuthentication
from .models import AlertPreferences

KEYS = ('checkin', 'checkout', 'auto', 'attendance', 'corrections', 'leave', 'wfh',
        'documents', 'announcements', 'birthday', 'anniversary', 'festivals',
        'holidays', 'updates', 'sound', 'vibration', 'haptics', 'quiet')
DEFAULTS = {**dict.fromkeys(KEYS, True), 'quiet': False, 'start': '22:00', 'end': '07:00'}


def options(uid):
    return AlertPreferences.objects.filter(user_id=uid).values_list('options', flat=True).first() or {}


def channel(settings, now=None):
    if settings.get('quiet'):
        clock = (now or current_ist()).strftime('%H:%M')
        start, end = settings['start'], settings['end']
        if (start <= clock < end if start < end else clock >= start or clock < end):
            return None
    return {(True, True): 'portal', (False, False): 'portal_silent',
            (True, False): 'portal_sound', (False, True): 'portal_vibrate'}[
                settings.get('sound', True), settings.get('vibration', True)]


class Options(serializers.Serializer):
    def get_fields(self):
        fields = {key: serializers.BooleanField() for key in KEYS}
        for key in ('start', 'end'):
            fields[key] = serializers.RegexField(r'^([01][0-9]|2[0-3]):[0-5][0-9]$')
        return fields

    def validate(self, attrs):
        if attrs['quiet'] and attrs['start'] == attrs['end']:
            raise serializers.ValidationError('Choose different start and end times.')
        return attrs


@never_cache
@api_view(['GET','PUT'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def preferences(request):
    if request.method == 'PUT':
        form = Options(data=request.data)
        form.is_valid(raise_exception=True)
        AlertPreferences.objects.update_or_create(user=request.user, defaults={'options': form.validated_data})
        return Response(form.validated_data)
    return Response({**DEFAULTS, **options(request.user.pk)})
