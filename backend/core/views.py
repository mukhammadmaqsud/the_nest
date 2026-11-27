import json
import logging
import re
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.db.models import F, Q
from django.middleware.csrf import get_token
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.decorators import api_view, permission_classes, throttle_classes, authentication_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .request_limits import SharedUserThrottle, limit_password_work, consume
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from django.views.decorators.csrf import csrf_protect
from django.conf import settings
from django.views.decorators.http import require_GET
from django.views.static import serve
from django.middleware.csrf import CsrfViewMiddleware
from functools import wraps
from .models import Profile, UserAgreement, Workspace
from .workspace_schema import canonical_workspace, legacy_workspace, LEGACY_REFRESH_COOKIE
from .workspace_validation import validate_workspace
from .auth_policy import password_allowed
from .account_email import canonical_email, mailbox_accounts, mailbox_reserved, quarantined
from .username_policy import normalize_username, validate_username, UsernamePolicyError
from .auth_throttles import PasswordIpThrottle, PasswordBurstThrottle, PasswordAccountThrottle
from .authentication import PublicEntryAuthentication

logger = logging.getLogger(__name__)

class AuthBootstrapThrottle(SharedUserThrottle):
    scope = 'bootstrap'

    def allow_request(self, request, view):
        # Render's health probe uses this existing no-DB endpoint too. Keep it
        # bounded without turning healthy periodic probes into hourly lockouts.
        if settings.REQUEST_LIMITS_ENABLED and request.path == '/api/auth/csrf/':
            self.retry_after = consume([(f'csrf:{self.get_ident(request)}', 600, 60)])
            return not self.retry_after
        return super().allow_request(request, view)


class AuthThrottle(SharedUserThrottle):
    scope = 'auth'


class ProfileWriteThrottle(SharedUserThrottle):
    scope = 'profile_write'
    rate = '60/min'

    def allow_request(self, request, view):
        return request.method == 'GET' or super().allow_request(request, view)

def require_csrf(view):
    @wraps(view)
    def checked(request, *args, **kwargs):
        middleware = CsrfViewMiddleware(lambda request: None)
        raw = request._request
        middleware.process_request(raw)
        rejection = middleware.process_view(raw, lambda request: None, (), {})
        if rejection:
            return Response({'detail': 'CSRF verification failed. Reload and retry.'}, status=403)
        return view(request, *args, **kwargs)
    return checked

class ProfileSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source='user_id', read_only=True)
    focusSeconds = serializers.SerializerMethodField()
    currentGoal = serializers.CharField(source='current_goal', required=False, allow_blank=True, max_length=240)
    isPublic = serializers.BooleanField(source='is_public', required=False)
    onboardingComplete = serializers.BooleanField(source='onboarding_complete', required=False)
    phoneNumber = serializers.CharField(source='phone_number', required=False, allow_blank=True, max_length=40)
    phoneVisibility = serializers.ChoiceField(source='phone_visibility', choices=['nobody', 'contacts', 'everyone'], required=False)
    messagePolicy = serializers.ChoiceField(source='message_policy', choices=['everyone', 'requests', 'contacts'], required=False)
    phoneVerified = serializers.SerializerMethodField()
    class Meta:
        model = Profile
        fields = ['id', 'nickname', 'name', 'role', 'bio', 'avatar', 'interests', 'socials', 'currentGoal', 'isPublic', 'onboardingComplete', 'focusSeconds', 'phoneNumber', 'phoneVisibility', 'phoneVerified', 'messagePolicy']
        read_only_fields = ['role']
    def get_phoneVerified(self, profile):
        # A manually entered number is never an authentication credential.
        return False
    def validate_phoneNumber(self, value):
        value = re.sub(r'[\s().-]', '', value)
        if value and not re.fullmatch(r'\+[1-9][0-9]{7,14}', value):
            raise serializers.ValidationError('Use an international phone number, for example +998901234567.')
        return value
    def validate_messagePolicy(self, value):
        # Older installed clients may still submit "everyone". It must not bypass requests.
        return 'requests' if value == 'everyone' else value
    def to_representation(self, profile):
        data = super().to_representation(profile)
        if data.get('messagePolicy') == 'everyone':
            data['messagePolicy'] = 'requests'
        viewer = self.context.get('viewer')
        if getattr(viewer, 'pk', None) != profile.user_id:
            from messaging.models import SavedContact, UserBlock
            visible = profile.is_public and profile.phone_visibility == 'everyone'
            if profile.is_public and profile.phone_visibility == 'contacts' and getattr(viewer, 'is_authenticated', False):
                visible = SavedContact.objects.filter(owner_id=profile.user_id, person=viewer).exists()
            if visible and getattr(viewer, 'is_authenticated', False):
                visible = not UserBlock.objects.filter(Q(owner=viewer, person_id=profile.user_id) | Q(owner_id=profile.user_id, person=viewer)).exists()
            if not visible:
                data.pop('phoneNumber', None)
                data.pop('phoneVerified', None)
            data.pop('phoneVisibility', None)
            data.pop('messagePolicy', None)
        return data
    def get_focusSeconds(self, profile):
        workspace = Workspace.objects.filter(user=profile.user).first()
        if not workspace:
            return 0
        return sum(s.get('focusSeconds', 0) for s in workspace.data.get('timer', {}).get('history', []))
    def validate_avatar(self, file):
        if file.size > 2 * 1024 * 1024:
            raise serializers.ValidationError('Avatar must be smaller than 2 MB.')
        if file.image.format not in ('JPEG', 'PNG', 'WEBP'):
            raise serializers.ValidationError('Choose a JPG, PNG or WebP avatar.')
        if max(file.image.size) > 4096:
            raise serializers.ValidationError('Avatar dimensions must be at most 4096 x 4096 pixels.')
        return file
    def update(self, instance, validated_data):
        previous = instance.avatar.name if instance.avatar else ''
        storage = instance.avatar.storage
        permissions_changed = any(key in validated_data and validated_data[key] != getattr(instance, key)
                                  for key in ('message_policy', 'is_public', 'phone_visibility'))
        try:
            with transaction.atomic():
                updated = super().update(instance, validated_data)
                if permissions_changed:
                    from messaging.models import DirectConversation
                    from messaging.contacts import publish_profile_change
                    DirectConversation.objects.for_member(instance.user).update(version=F('version') + 1)
                    transaction.on_commit(lambda: publish_profile_change(instance.user_id))
        except Exception:
            # A failed file upload must not leave an unsaved FieldFile on the
            # cached profile or poison a caller's surrounding transaction.
            uploaded = instance.avatar
            if uploaded and uploaded.name != previous and getattr(uploaded, '_committed', False):
                try:
                    storage.delete(uploaded.name)
                except Exception:
                    logger.warning('Failed profile update avatar cleanup was deferred.')
            try:
                instance.refresh_from_db()
            except Profile.DoesNotExist:
                # A permanent deletion may have won the race with the upload.
                pass
            raise
        if previous and updated.avatar.name != previous:
            def cleanup_previous():
                try:
                    storage.delete(previous)
                except Exception:
                    logger.warning('Previous avatar cleanup was deferred.')
            transaction.on_commit(cleanup_previous)
        return updated
    def validate_nickname(self, value):
        value = normalize_username(value)
        if self.instance is None or value != self.instance.nickname:
            try:
                value = validate_username(value)
            except UsernamePolicyError as error:
                raise serializers.ValidationError(str(error), code=error.code) from None
        if Profile.objects.all_with_deleted().filter(nickname=value).exclude(pk=getattr(self.instance, 'pk', None)).exists():
            raise serializers.ValidationError('Nickname is already taken.')
        return value
    def validate_interests(self, value):
        if not isinstance(value, list) or len(value) > 20 or any(not isinstance(v, str) or len(v) > 50 for v in value):
            raise serializers.ValidationError('Use up to 20 interests, each under 50 characters.')
        return value
    def validate_socials(self, value):
        if not isinstance(value, dict) or len(value) > 10:
            raise serializers.ValidationError('Invalid social links.')
        for key, url in value.items():
            if key not in ['website', 'telegram', 'instagram', 'github', 'linkedin']:
                raise serializers.ValidationError('Unsupported social link.')
            serializers.URLField().run_validation(url)
            if not url.startswith('https://'):
                raise serializers.ValidationError('Social links must use HTTPS.')
        return value

def user_data(user):
    profile = Profile.objects.get(user=user)
    return {'id': str(user.pk), 'name': profile.name, 'email': user.email, 'role': profile.role, 'isStaff': user.is_staff, 'teacherModeEnabled': settings.TEACHER_MODE_ENABLED, 'profile': ProfileSerializer(profile, context={'viewer': user}).data}

def session_response(user, provider='password', request=None, device=None):
    from .devices import COOKIE, enroll_device
    from .auth_policy import teacher_paused, TeacherModePaused
    from .owner_access import verified_owner
    if teacher_paused(user) and not (provider == 'google' and verified_owner(user)):
        raise TeacherModePaused()
    with transaction.atomic():
        get_user_model().objects.select_for_update().get(pk=user.pk)
        device, browser_cookie = enroll_device(user, request, device)
        token = RefreshToken.for_user(user)
        token['provider'], token['sid'] = provider, str(device.pk)
        response = Response({'user': user_data(user), 'accessToken': str(token.access_token)})
        refresh_max_age = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
        response.set_cookie('anordesk_refresh', str(token), httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, max_age=refresh_max_age, path='/api/auth/')
        response.set_cookie(COOKIE, browser_cookie, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, max_age=365 * 86400, path='/api/auth/')
        response['Cache-Control'] = 'private, no-store'
        return response

@api_view(['GET'])
@authentication_classes([PublicEntryAuthentication])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
def csrf(request):
    return Response({'csrfToken': get_token(request)})

@csrf_protect
@api_view(['POST'])
@authentication_classes([PublicEntryAuthentication])
@permission_classes([AllowAny])
@throttle_classes([PasswordIpThrottle, PasswordBurstThrottle, PasswordAccountThrottle])
@require_csrf
@limit_password_work
def register(request):
    if settings.GOOGLE_AUTH_ONLY:
        return Response({'detail': 'Please sign in with Google.'}, status=403)
    if not isinstance(request.data, dict):
        return Response({'detail': 'Invalid registration details.'}, status=400)
    email = canonical_email(str(request.data.get('email', '')))
    nickname = str(request.data.get('nickname', ''))
    name = str(request.data.get('name', '')).strip()
    password = request.data.get('password', '')
    try:
        role = serializers.ChoiceField(choices=Profile.Role.choices).run_validation(request.data.get('role', 'STUDENT'))
        if role == Profile.Role.TEACHER and not (settings.TEACHER_MODE_ENABLED and settings.TEACHER_REGISTRATION_OPEN):
            return Response({'code': 'teacher_registration_closed', 'detail': 'Teacher registration is temporarily paused.'}, status=403)
        serializers.EmailField().run_validation(email)
        nickname = validate_username(nickname)
        serializers.CharField(max_length=100).run_validation(name)
        password = serializers.CharField(min_length=8, max_length=128, trim_whitespace=False).run_validation(password)
        candidate = get_user_model()(username=email, email=email, first_name=name)
        validate_password(password, candidate)
        with transaction.atomic():
            if mailbox_accounts(email).exists() or mailbox_reserved(email):
                return Response({'code': 'email_already_registered', 'detail': 'This email already has an account. Sign in instead.'}, status=400)
            user = get_user_model().objects.create_user(username=email, email=email, password=password)
            Profile.objects.create(user=user, name=name, nickname=nickname, role=role)
            return session_response(user, request=request)
    except UsernamePolicyError as error:
        return Response({'code': error.code, 'detail': str(error)}, status=400)
    except (ValidationError, serializers.ValidationError) as error:
        return Response({'detail': str(error)}, status=400)
    except IntegrityError:
        if mailbox_accounts(email).exists() or mailbox_reserved(email):
            return Response({'code': 'email_already_registered', 'detail': 'This email already has an account. Sign in instead.'}, status=400)
        return Response({'detail': 'Email or nickname is already registered.'}, status=400)

@csrf_protect
@api_view(['POST'])
@authentication_classes([PublicEntryAuthentication])
@permission_classes([AllowAny])
@throttle_classes([PasswordIpThrottle, PasswordBurstThrottle, PasswordAccountThrottle])
@require_csrf
@limit_password_work
def login(request):
    if settings.GOOGLE_AUTH_ONLY:
        return Response({'detail': 'Please sign in with Google.'}, status=403)
    if not isinstance(request.data, dict) or not isinstance(request.data.get('password', ''), str):
        return Response({'detail': 'Invalid login details.'}, status=400)
    email = canonical_email(str(request.data.get('email', '')))
    if len(email) > 254 or len(request.data.get('password', '')) > 128:
        return Response({'detail': 'Invalid login details.'}, status=400)
    # Older accounts and Google-linked accounts may use an internal username.
    # The sign-in form accepts email; ambiguous email ownership must fail closed.
    matches = list(mailbox_accounts(email).values_list('username', flat=True)[:2]) if email else []
    user = None
    if len(matches) == 1:
        user = authenticate(username=matches[0], password=request.data.get('password', ''))
    else:
        # Preserve Django's dummy hash for unknown email addresses without
        # authenticating an old internal username that happens to be that email.
        get_user_model()().set_password(request.data.get('password', ''))
    if not user or not Profile.objects.filter(user=user).exists():
        return Response({'detail': 'Email or password is incorrect.'}, status=401)
    if not password_allowed(user):
        return Response({'code': 'google_sign_in_required', 'detail': 'Please sign in with Google.'}, status=403)
    return session_response(user, request=request)

@csrf_protect
@api_view(['POST'])
@authentication_classes([PublicEntryAuthentication])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
@require_csrf
def refresh(request):
    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
    from .devices import find_device
    try:
        token = RefreshToken(request.COOKIES.get('anordesk_refresh') or request.COOKIES.get(LEGACY_REFRESH_COOKIE, ''))
        with transaction.atomic():
            user = get_user_model().objects.select_for_update().get(pk=token['user_id'], is_active=True)
            OutstandingToken.objects.select_for_update().filter(jti=token['jti']).first()
            token.check_blacklist()
            if not Profile.objects.filter(user=user).exists() or quarantined(user):
                raise TokenError('Account unavailable')
            if token.get('provider') != 'google' and not password_allowed(user):
                raise TokenError('Please sign in with Google.')
            if settings.GOOGLE_AUTH_ONLY and (token.get('provider') != 'google' or not hasattr(user, 'google_identity')):
                return Response({'detail': 'Please sign in with Google.'}, status=401)
            device = find_device(user.pk, token.get('sid')) if 'sid' in token else None
            if 'sid' in token and not device:
                raise TokenError('Device revoked')
            # Legacy refresh cookies upgrade into one of the two registered slots.
            response = session_response(user, provider=token.get('provider', 'password'), request=request, device=device)
            token.blacklist()
            return response
    except (TokenError, get_user_model().DoesNotExist):
        return Response({'detail': 'Please sign in again.'}, status=401, headers={'Cache-Control': 'no-store'})

@csrf_protect
@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
@require_csrf
def logout(request):
    from .devices import find_device, revoke_device
    clear_cookie = True
    with transaction.atomic():
        actor_id = request.user.pk if request.user.is_authenticated else None
        access_sid = request.auth.get('sid') if request.auth else None
        if actor_id:
            get_user_model().objects.select_for_update().get(pk=actor_id)
            device = find_device(actor_id, access_sid)
            if device:
                revoke_device(device)
        try:
            token = RefreshToken(request.COOKIES.get('anordesk_refresh') or request.COOKIES.get(LEGACY_REFRESH_COOKIE, ''))
            expected = str(actor_id) if actor_id is not None else request.headers.get('X-Account-Id')
            if expected is not None and str(token['user_id']) != expected:
                # Another tab may have signed into a different account. Never
                # revoke or clear that account's shared cookie from this tab.
                clear_cookie = False
            else:
                if actor_id is None:
                    get_user_model().objects.select_for_update().get(pk=token['user_id'])
                device = find_device(token['user_id'], token.get('sid'))
                if device:
                    revoke_device(device)
                token.blacklist()
        except (TokenError, get_user_model().DoesNotExist):
            pass
    response = Response(status=204)
    if clear_cookie:
        response.delete_cookie(LEGACY_REFRESH_COOKIE, path='/api/auth/', samesite=settings.SESSION_COOKIE_SAMESITE)
        response.delete_cookie('anordesk_refresh', path='/api/auth/', samesite=settings.SESSION_COOKIE_SAMESITE)
    response['Cache-Control'] = 'no-store'
    return response

@api_view(['GET', 'PATCH'])
@throttle_classes([ProfileWriteThrottle])
def me(request):
    if request.method == 'PATCH':
        serializer = ProfileSerializer(request.user.profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
    return Response(user_data(request.user), headers={'Cache-Control': 'private, no-store'})

@api_view(['GET'])
@permission_classes([AllowAny])
def public_profile(request, nickname):
    profile = Profile.objects.filter(nickname=nickname.lower(), user__is_active=True).first()
    if not profile:
        return Response({'detail': 'Profile is private or does not exist.'}, status=404)
    if not profile.is_public and profile.user_id != request.user.pk:
        return Response({'id': str(profile.user_id), 'nickname': profile.nickname, 'isPublic': False}, headers={'Cache-Control': 'private, no-store'})
    response = Response(ProfileSerializer(profile, context={'viewer': request.user}).data)
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['GET'])
@permission_classes([AllowAny])
def site_flags(request):
    # Per-user answer for the "under construction" gate: staff and the listed
    # owner accounts keep the real pages while the catalogue is being filled.
    nickname = ''
    if request.user.is_authenticated:
        nickname = (Profile.objects.filter(user=request.user).values_list('nickname', flat=True).first() or '').casefold()
    allowed = request.user.is_staff or nickname in settings.BUILD_NOTICE_NICKNAMES
    return Response(
        {'buildNotice': settings.BUILD_NOTICE and not allowed},
        headers={'Cache-Control': 'private, no-store'},
    )


@require_GET
def legacy_avatar(request, filename):
    # Existing local avatars may still exist. Unlike Django's debug-only static()
    # helper, this narrow route also works with the production ASGI server.
    if filename.rsplit('.', 1)[-1].lower() not in ('jpg', 'jpeg', 'png', 'webp', 'gif'):
        from django.http import Http404
        raise Http404
    return serve(request, filename, document_root=settings.MEDIA_ROOT / 'avatars')

@api_view(['GET'])
def workspace_revision(request):
    item = Workspace.objects.filter(user=request.user).values('revision').first()
    response = Response(item if item else {'detail': 'Workspace does not exist.'}, status=200 if item else 404)
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['GET', 'PUT', 'DELETE'])
def workspace(request):
    from .norpad_formats import CAPABILITY, readable_workspace, protect_rich_content
    rich_client = request.headers.get('X-NorPad-Features') == CAPABILITY
    if request.method == 'PUT' and not isinstance(request.data, dict):
        return Response({'detail': 'Invalid workspace structure.'}, status=400)
    with transaction.atomic():
        rows = Workspace.objects.all() if request.method == 'GET' else Workspace.objects.select_for_update()
        item = rows.filter(user=request.user).first()
        if not item:
            return Response({'detail': 'Workspace does not exist.'}, status=404)
        if request.method == 'DELETE':
            item.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        if request.method == 'PUT':
            if request.data.get('revision') != item.revision:
                return Response({'detail': 'Workspace changed on another device. Reload to continue.', 'revision': item.revision}, status=409)
            data = request.data.get('data')
            if not isinstance(data, dict) or len(json.dumps(data)) > 10 * 1024 * 1024:
                return Response({'detail': 'Invalid or oversized workspace.'}, status=400)
            data = canonical_workspace(data)
            validate_workspace(data)
            if not rich_client:
                protect_rich_content(canonical_workspace(item.data), data)
            item.archive_removed_content(data)
            item.data = data
            item.revision += 1
            item.save()
        data = canonical_workspace(item.data)
        if not rich_client:
            data = readable_workspace(data)
        if request.headers.get('X-Workspace-Schema') != 'norpad-v1':
            data = legacy_workspace(data)
        return Response({'data': data, 'revision': item.revision, 'timerSessionDay': True}, headers={'X-NorPad-Features': CAPABILITY})


@api_view(['GET', 'POST'])
@throttle_classes([ProfileWriteThrottle])
def consents(request):
    """Per-version consent receipts for the terms/watermark notices shown on first entry."""
    required = settings.CONSENT_REQUIREMENTS
    if request.method == 'POST':
        payload = request.data if isinstance(request.data, dict) else {}
        accepted_keys = payload.get('accepted')
        # Nested objects are unhashable, so check element types before the set comparison.
        if not isinstance(accepted_keys, list) or not all(isinstance(key, str) for key in accepted_keys) \
                or not set(accepted_keys) <= set(required):
            raise DRFValidationError({'accepted': 'accepted must be a list of agreement keys.'})
        for key in accepted_keys:
            UserAgreement.objects.get_or_create(user=request.user, key=key, version=required[key])
    accepted = {
        row.key: row.accepted_at.isoformat()
        for row in UserAgreement.objects.filter(user=request.user, key__in=list(required))
        if row.version == required[row.key]
    }
    return Response({
        'required': [{'key': key, 'version': version} for key, version in required.items()],
        'accepted': accepted,
        'pending': [key for key, version in required.items() if key not in accepted],
    }, headers={'Cache-Control': 'private, no-store'})
