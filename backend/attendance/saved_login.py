from django.contrib.auth.models import User
from django.core import signing
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view, authentication_classes
from rest_framework.response import Response

AGE = 30 * 86400
SALT = 'portal-saved-login-v1'


def stamp(user):
    profile = getattr(user, 'profile', None)
    values = [user.password, user.username, user.is_superuser, getattr(profile, 'role', None),
              getattr(profile, 'access_version', 0), getattr(profile, 'is_first_login', False)]
    return salted_hmac(SALT, repr(values)).hexdigest()


def cookie(uid):
    return f'__Host-portal-saved-{uid}'


def remember(request, user, response):
    mode = request.data.get('remember')
    if response.data['is_first_login'] or mode not in ('web', 'android'):
        return response
    if request.headers.get('X-Requested-With') != 'XMLHttpRequest':
        return response
    return renew(mode, user, response)


def renew(mode, user, response):
    token = signing.dumps([user.pk, stamp(user)], salt=SALT)
    if mode == 'web':
        response.set_cookie(cookie(user.pk), token, max_age=AGE, secure=True,
                            httponly=True, samesite='Strict', path='/')
    else:
        response.data['saved_token'] = token
    response.data['remembered'] = True
    return response


@never_cache
@api_view(['POST', 'DELETE'])
@authentication_classes([])
def saved_login(request):
    from .views import login_response
    uid = request.data.get('user_id')
    if type(uid) is not int or uid < 1 or request.headers.get('X-Requested-With') != 'XMLHttpRequest':
        return Response(status=400)
    if request.method == 'DELETE':
        response = Response(status=204)
        response.delete_cookie(cookie(uid), path='/', samesite='Strict')
        return response
    token = request.data.get('saved_token', request.COOKIES.get(cookie(uid)))
    if isinstance(token, str):
        try:
            pk, digest = signing.loads(token, salt=SALT, max_age=AGE)
            if pk == uid:
                user = User.objects.select_related('profile').get(pk=pk, is_active=True)
                if constant_time_compare(digest, stamp(user)):
                    mode = 'android' if 'saved_token' in request.data else 'web'
                    return renew(mode, user, login_response(user))
        except (signing.BadSignature, User.DoesNotExist, ValueError, TypeError):
            pass
    return Response({'error': 'Please enter your password again.'}, status=401)
