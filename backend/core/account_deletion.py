"""Verified-owner permanent deletion, with durable cleanup of stored avatars."""
import logging
from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from .avatar_storage import AvatarStorage, REMOTE_NAME, storage_configuration
from .deletion_graph import plan_v1, purge_v1
from .devices import revoke_account_sessions
from .models import AccountDeletion, Profile
from .owner_access import owner_email, verified_owner

logger = logging.getLogger(__name__)
LABELS = {
    'profiles': 'Profil', 'workspaces': 'NorPad va Timer ish maydoni', 'workspace_archives': 'Savat va saqlangan nusxalar',
    'ai_chats': 'RuddyAI suhbatlari', 'ai_turns': 'AI savol-javoblari', 'chats': 'Messenger suhbatlari', 'messages': 'Xabarlar',
    'contacts': 'Kontakt yozuvlari', 'blocks': 'Bloklash yozuvlari', 'courses': 'O‘zi yaratgan kurslar',
    'lesson_questions': 'Darsdagi savol va javoblar', 'lesson_progress': 'Dars natijalari', 'enrollments': 'Kursga yozilishlar',
    'purchases': 'Xarid yozuvlari', 'devices': 'Qurilma ulanishlari', 'google_identities': 'Google ulanishi',
    'reset_grants': 'Tiklash ruxsatlari', 'tokens': 'Kirish tokenlari', 'sessions': 'Brauzer sessiyalari',
    'email_records': 'Eski email yozuvlari', 'avatars': 'Profil rasmi',
}


class AccountDeletionError(ValueError):
    pass


def confirmation_for(user):
    profile = Profile._base_manager.filter(user=user).first()
    return profile.nickname if profile else str(user.pk)


def ensure_deletable(actor, user):
    if not verified_owner(actor):
        raise PermissionError('Owner access required')
    if user.pk == actor.pk or owner_email(user) or user.is_staff or user.is_superuser:
        raise AccountDeletionError('Boshqaruvchi hisobini bu yerdan o‘chirib bo‘lmaydi.')


def preview(user):
    plan = plan_v1(apps, 'default', user.pk)
    counts = {key: rows.count() for key, rows in plan[0].items()}
    profile = Profile._base_manager.filter(user=user).first()
    counts['avatars'] = int(bool(profile and profile.avatar))
    if profile and profile.avatar:
        counts['shared_avatar_retained'] = int(Profile._base_manager.exclude(user=user).filter(avatar=profile.avatar.name).exists())
    return counts


def cleanup_file(receipt_id, using='default'):
    with transaction.atomic(using=using):
        receipt = AccountDeletion.objects.using(using).select_for_update().get(pk=receipt_id)
        if receipt.completed_at:
            return True
        name = receipt.avatar_name
        try:
            if name:
                shared = Profile._base_manager.using(using).filter(avatar=name).exists()
                if shared:
                    receipt.summary = {**receipt.summary, 'shared_avatar_retained': 1}
                else:
                    remote = REMOTE_NAME.fullmatch(name)
                    if remote:
                        project, bucket, _headers = storage_configuration()
                        if not isinstance(default_storage, AvatarStorage) or (project, bucket) != remote.groups()[:2]:
                            raise AccountDeletionError('avatar_storage_configuration_mismatch')
                    default_storage.delete(name)
            receipt.completed_at = timezone.now()
            receipt.avatar_name = ''
            receipt.file_error = ''
        except Exception:
            # The receipt survives a timeout/process exit and can be retried.
            receipt.file_error = 'Profil rasmini tozalab bo‘lmadi. Saqlash xizmatini tekshirib, qayta urinib ko‘ring.'
            logger.warning('Account avatar cleanup pending for receipt %s', receipt.pk)
        receipt.save(using=using, update_fields=['completed_at', 'avatar_name', 'file_error', 'summary'])
        return bool(receipt.completed_at)


def delete_account(actor, user_id, confirmation):
    try:
        with transaction.atomic():
            user = get_user_model().objects.select_for_update().get(pk=user_id)
            ensure_deletable(actor, user)
            if confirmation.strip().removeprefix('@').casefold() != confirmation_for(user).casefold():
                raise AccountDeletionError('Tasdiqlash uchun username’ni aynan kiriting.')
            plan = plan_v1(apps, 'default', user.pk)
            counts = {key: rows.count() for key, rows in plan[0].items()}
            profile = Profile._base_manager.select_for_update().filter(user=user).first()
            avatar = profile.avatar.name if profile and profile.avatar else ''
            counts['avatars'] = int(bool(avatar))
            revoke_account_sessions(user)
            peers = purge_v1(apps, 'default', user.pk, plan)
            receipt = AccountDeletion.objects.create(deleted_user_id=user_id, requested_by=actor,
                summary=counts, avatar_name=avatar, completed_at=None if avatar else timezone.now())
            def after_commit():
                if avatar:
                    cleanup_file(receipt.pk)
                from messaging.contacts import publish
                publish([(peer, {'type': 'permissions.changed'}) for peer in peers])
            transaction.on_commit(after_commit)
        return receipt
    except ProtectedError:
        raise AccountDeletionError('Bog‘langan yozuvlarni o‘chirib bo‘lmadi. Hech qanday ma’lumot o‘zgartirilmadi.') from None
