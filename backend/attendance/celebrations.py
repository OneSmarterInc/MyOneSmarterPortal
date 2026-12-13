from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .letter_auth import LetterAuthentication
from .models import CelebrationRun, CelebrationSettings, Notification, UserProfile
from .push import enqueue


class Preferences(serializers.ModelSerializer):
    class Meta:
        model = CelebrationSettings
        fields = ('share_birthday', 'share_anniversary', 'alerts')


def occurrences(profile, today, horizon=30):
    if profile.role not in ('employee', 'intern'):
        return
    end = today + timedelta(days=horizon)
    for kind, start in [('birthday', profile.date_of_birth), ('anniversary', profile.joining_date)]:
        if not start:
            continue
        for year in range(today.year, end.year + 1):
            if year <= start.year:
                continue
            try:
                day = start.replace(year=year)
            except ValueError:  # Observe leap-day celebrations on Feb 28 in other years.
                day = start.replace(year=year, day=28)
            if today <= day <= end:
                yield kind, day, year - start.year if kind == 'anniversary' else None


def preferences(user):
    return getattr(user, 'celebrations', None) or CelebrationSettings(user=user)


@never_cache
@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def celebrations(request):
    user = request.user
    if request.method == 'POST':
        values = Preferences(data=request.data, partial=True)
        values.is_valid(raise_exception=True)
        settings, _ = CelebrationSettings.objects.update_or_create(
            user=user, defaults=values.validated_data)
        return Response(Preferences(settings).data)

    today = current_ist().date()
    profiles = UserProfile.objects.filter(user__is_active=True).filter(
        Q(user=user) | Q(user__celebrations__share_birthday=True)
        | Q(user__celebrations__share_anniversary=True)
    ).select_related('user__celebrations')
    events = []
    for profile in profiles:
        person = profile.user
        own = person.pk == user.pk
        for kind, day, years in occurrences(profile, today):
            if not own and not getattr(preferences(person), 'share_' + kind):
                continue
            events.append(dict(id=f'{day}-{kind}-{person.pk}', kind=kind, day=day,
                               name=person.get_full_name() or person.username, own=own,
                               years=years, photo=request.build_absolute_uri(
                                   profile.profile_photo.url) if profile.profile_photo else None))
    events.sort(key=lambda e: (e['day'], not e['own'], e['name']))
    return Response(dict(today=today, events=events, settings=Preferences(preferences(user)).data))


@transaction.atomic
def daily_alerts():
    now = current_ist()
    if now.hour < 9 or not CelebrationRun.objects.get_or_create(day=now.date())[1]:
        return 0
    profiles = list(UserProfile.objects.filter(user__is_active=True,
        role__in=['employee', 'intern', 'manager']).select_related('user__celebrations'))
    private = {}
    shared = set()
    for profile in profiles:
        for kind, _, _ in occurrences(profile, now.date(), 0):
            private.setdefault(profile.user_id, set()).add(kind)
            if getattr(preferences(profile.user), 'share_' + kind):
                shared.add(kind)
    notes = []
    for profile in profiles:
        mine = private.get(profile.user_id, set())
        if not (mine or shared) or not preferences(profile.user).alerts:
            continue
        if mine:
            message = ' and '.join('happy birthday' if k == 'birthday' else
                                   'happy work anniversary' for k in sorted(mine)).capitalize() + '!'
        else:
            message = 'Celebrate ' + ' and '.join('birthdays' if k == 'birthday' else
                'work anniversaries' for k in sorted(shared)) + ' with your team today.'
        # Reuse the informational notification type (no request link).
        notes.append(Notification.objects.create(user_id=profile.user_id,
            destination='announcement', title='OneSmarter celebrations', message=message))
    enqueue(notes)
    return len(notes)
