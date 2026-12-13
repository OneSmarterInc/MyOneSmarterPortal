from datetime import timedelta

from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import Q
from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .letter_auth import LetterAuthentication
from .notifications import ManagerOnly
from .models import CompanyCelebration, CelebrationRun, CelebrationSettings, Notification, UserProfile
from .push import enqueue


PERSONAL = {'birthday', 'anniversary', 'achievement', 'gratitude', 'welcome'}


class CompanyEvent(serializers.ModelSerializer):
    class Meta:
        model = CompanyCelebration
        fields = ('id', 'title', 'message', 'theme', 'day', 'recipient', 'recipient_name')

    recipient_name = serializers.SerializerMethodField()

    def get_recipient_name(self, event):
        if event.recipient_id:
            return event.recipient.get_full_name() or event.recipient.username
        return None

    def validate(self, attrs):
        if self.instance and self.instance.recipient_id and attrs['theme'] != self.instance.theme:
            raise serializers.ValidationError({'theme': 'Cannot change a private milestone to a broadcast.'})
        if attrs['theme'] not in PERSONAL:
            attrs['recipient'] = None
            return attrs
        recipient = attrs.get('recipient')
        profile = getattr(recipient, 'profile', None)
        if not profile or not recipient.is_active or profile.role not in ('intern', 'employee'):
            raise serializers.ValidationError({'recipient': 'Select an active employee or intern.'})
        if attrs['theme'] not in ('achievement', 'gratitude'):
            raise serializers.ValidationError({'theme': 'Profile dates determine this celebration automatically.'})
        if self.instance and self.instance.recipient_id != recipient.pk:
            raise serializers.ValidationError({'recipient': 'Cannot transfer a milestone.'})
        return attrs

    def validate_day(self, value):
        if value < current_ist().date():
            raise serializers.ValidationError('Choose today or a future date in India.')
        return value


@never_cache
@api_view(['GET', 'POST', 'PUT', 'DELETE'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
def manage_celebrations(request, pk=None):
    today = current_ist().date()
    if request.method == 'GET' and pk is None:
        events = CompanyCelebration.objects.filter(day__gte=today).select_related("recipient")
        return Response(dict(today=today, events=CompanyEvent(events, many=True).data))
    if request.method == 'POST' and pk is None:
        form = CompanyEvent(data=request.data)
        form.is_valid(raise_exception=True)
        form.save(created_by=request.user)
        return Response(form.data, status=201)
    if pk and request.method in ('PUT', 'DELETE'):
        event = get_object_or_404(CompanyCelebration, pk=pk, day__gte=today)
        if request.method == 'DELETE':
            event.delete()
            return Response(status=204)
        form = CompanyEvent(event, data=request.data)
        form.is_valid(raise_exception=True)
        form.save()
        return Response(form.data)
    return Response(status=405)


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
    # Older Android versions understand personal milestones only.
    if request.query_params.get('company') == '1':
        company = CompanyCelebration.objects.filter(day__range=(today, today + timedelta(days=30)))
        for event in company.filter(Q(recipient=None) | Q(recipient=user)):
            events.append(dict(id=f'{event.day}-company-{event.pk}', kind='company',
                               name=event.title, message=event.message, day=event.day,
                               theme=event.theme, own=event.recipient_id == user.pk))
    events.sort(key=lambda e: (e['day'], not e['own'], e['name']))
    profile = getattr(user, 'profile', None)
    joined = profile.joining_date if profile and profile.role in ('employee', 'intern') else None
    return Response(dict(today=today, events=events, joined=joined, settings=Preferences(preferences(user)).data))


@transaction.atomic
def daily_alerts():
    now = current_ist()
    if now.hour < 9 or not CelebrationRun.objects.get_or_create(day=now.date())[1]:
        return 0
    profiles = list(UserProfile.objects.filter(user__is_active=True,
        role__in=['employee', 'intern', 'manager']).select_related('user__celebrations', 'user__alert_preferences'))
    private = {}
    shared = set()
    for profile in profiles:
        for kind, _, _ in occurrences(profile, now.date(), 0):
            private.setdefault(profile.user_id, set()).add(kind)
            if getattr(preferences(profile.user), 'share_' + kind):
                shared.add(kind)
    recipients = set(CompanyCelebration.objects.filter(day=now.date()).values_list('recipient_id', flat=True))
    notes = []
    for profile in profiles:
        settings = getattr(getattr(profile.user, 'alert_preferences', None), 'options', {})
        company_day = (None in recipients or profile.user_id in recipients) and settings.get('festivals', True)
        enabled = {k for k in ('birthday', 'anniversary') if settings.get(k, True)}
        mine = private.get(profile.user_id, set()) & enabled
        visible = shared & enabled
        if not (mine or visible or company_day) or not preferences(profile.user).alerts:
            continue
        if mine:
            message = ' and '.join('happy birthday' if k == 'birthday' else
                                   'happy work anniversary' for k in sorted(mine)).capitalize() + '!'
        elif company_day:
            message = 'See today’s celebrations on your OneSmarter dashboard.'
        else:
            message = 'Celebrate ' + ' and '.join('birthdays' if k == 'birthday' else
                'work anniversaries' for k in sorted(visible)) + ' with your team today.'
        # Reuse the informational notification type (no request link).
        notes.append(Notification.objects.create(user_id=profile.user_id,
            category=sorted(mine or ({'festivals'} if company_day else visible))[0],
            destination='announcement', title='OneSmarter celebrations', message=message))
    enqueue(notes)
    return len(notes)
