"""A server-rendered owner console; it is not part of the public SPA bundle."""
import io
import re
from datetime import timedelta
from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth import get_user_model
from django.db import transaction, IntegrityError
from django.db.models import Count, Q
from django.http import Http404, HttpResponseRedirect, FileResponse
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from .auth_policy import password_allowed
from .devices import revoke_account_sessions
from .models import AccountDevice, EmailQuarantine, PasswordResetGrant, Profile, UsernameRule
from .account_email import canonical_email, mailbox_accounts, quarantined
from .password_reset import issue_reset
from .owner_access import owner_email, verified_owner
from .username_policy import normalize_username
from .account_deletion import AccountDeletionError, LABELS, cleanup_file, confirmation_for, delete_account, ensure_deletable, preview
from .models import AccountDeletion, RubyStudyTurn


class OwnerSite(admin.AdminSite):
    site_header = 'AnorDesk boshqaruvi'
    site_title = 'AnorDesk — boshqaruv'
    index_title = 'Hisoblar va username qoidalari'
    site_url = '/app'
    index_template = 'owner_console/index.html'

    def get_urls(self):
        return [path('system/', self.admin_view(self.system_status), name='system_status'),
            path('showcase/', self.admin_view(self.showcase), name='showcase')] + super().get_urls()

    def showcase(self, request):
        """Runs the seed_showcase command for deployments where Shell and SSH are unavailable."""
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from courses.management.commands.seed_showcase import DEFAULT_STUDENT, DEFAULT_TEACHER, GROUPS, SLUG_PREFIX
        from courses.models import Course
        from classroom.models import StudyGroup

        if request.method == 'POST':
            action = request.POST.get('action') or ''
            teacher = (request.POST.get('teacher') or '').strip()
            student = (request.POST.get('student') or '').strip()
            cleaning = action == 'clean'
            if action not in ('seed', 'clean') or (cleaning and not request.POST.get('confirm')):
                messages.error(request, 'Amal tasdiqlanmadi.')
            else:
                output = io.StringIO()
                try:
                    call_command('seed_showcase', teacher=teacher, student='' if cleaning else student, clean=cleaning, stdout=output)
                except CommandError as error:
                    messages.error(request, str(error))
                else:
                    report = output.getvalue().strip()
                    messages.success(request, report)
                    LogEntry.objects.create(user=request.user, object_repr=f'showcase:{teacher}', action_flag=CHANGE,
                        change_message=('Namunaviy kurs va sinflar o‘chirildi.' if cleaning else 'Namunaviy kurs va sinflar yuklandi.') + f' {report}')
            return HttpResponseRedirect(reverse('owner_console:showcase'))

        request.current_app = self.name
        return TemplateResponse(request, 'owner_console/showcase.html', {
            **self.each_context(request), 'title': 'Namunaviy maʼlumotlar',
            'courses': Course.objects.filter(slug__startswith=SLUG_PREFIX).order_by('created_at'),
            'groups': StudyGroup.objects.filter(name__in=[data['name'] for data in GROUPS]).order_by('name'),
            'teacher': DEFAULT_TEACHER, 'student': DEFAULT_STUDENT,
        })

    def system_status(self, request):
        from .database_backup import create_backup, runtime_status
        from .automatic_backup import backup_status, request_backup
        diagnostic = None
        ai_diagnostic = None
        action = request.POST.get('action') if request.method == 'POST' else None
        diagnosing = action in ('messenger_check', 'ruddy_check')
        if action == 'ruddy_check':
            from .ruddy_runtime import runtime_check
            ai_diagnostic = runtime_check()
        if action == 'messenger_check':
            from django.core.handlers.asgi import ASGIRequest
            from messaging.runtime_checks import runtime_checks
            diagnostic = runtime_checks('ASGI' if isinstance(request, ASGIRequest) else 'WSGI')
        if request.method == 'POST' and request.POST.get('action') == 'backup_now':
            if settings.DATABASE_BACKUP_ENABLED:
                request_backup()
                messages.info(request, 'Zaxiralash so‘rovi yuborildi. Natijani ko‘rish uchun birozdan so‘ng sahifani yangilang.')
            else:
                messages.warning(request, 'Avtomatik zaxiralash server sozlamasida o‘chirilgan.')
            return HttpResponseRedirect(reverse('owner_console:system_status'))
        form = BackupForm(None if diagnosing else (request.POST or None))
        if request.method == 'POST' and not diagnosing and form.is_valid():
            output, size, digest = create_backup()
            try:
                LogEntry.objects.create(user=request.user, object_repr='Database backup', action_flag=CHANGE,
                    change_message='Baza nusxasi tayyorlandi. Brauzerga yuklab olish boshlandi; tashqi saqlash tasdiqlanmagan.')
            except Exception:
                output.close()
                raise
            response = FileResponse(output, as_attachment=True,
                filename=f'anordesk-data-{timezone.now():%Y%m%d-%H%M%S}.json.gz', content_type='application/gzip')
            response['Content-Length'] = size
            response['X-Backup-SHA256'] = digest
            return response
        request.current_app = self.name
        return TemplateResponse(request, 'owner_console/system_status.html', {
            **self.each_context(request), 'title': 'Server va zaxira nusxa', 'runtime': runtime_status(), 'form': form,
            'backup': backup_status(), 'diagnostic': diagnostic, 'ai_diagnostic': ai_diagnostic,
            'ai_failures': RubyStudyTurn.objects.filter(status='FAILED', updated_at__gte=timezone.now() - timedelta(days=1)).values('error_code').annotate(count=Count('pk')).order_by('-count'),
        })

    def has_permission(self, request):
        return request.user.is_staff and request.user.is_superuser and verified_owner(request.user)

    def get_app_list(self, request, app_label=None):
        apps = super().get_app_list(request, app_label)
        models = [model for app in apps for model in app['models']]
        for model in models:
            model['name'] = {'User': 'Foydalanuvchilar', 'UsernameRule': 'Username qoidalari',
                'AccountDeletion': 'Hisoblarni o‘chirish tarixi'}.get(model['object_name'], model['name'])
        return [{'name': 'Boshqaruv', 'app_label': 'anordesk', 'app_url': reverse('owner_console:index'), 'has_module_perms': True, 'models': models}] if models else []

    def login(self, request, extra_context=None):
        raise Http404

    def logout(self, request, extra_context=None):
        raise Http404

    def password_change(self, request, extra_context=None):
        raise Http404


owner_site = OwnerSite(name='owner_console')


class BackupForm(forms.Form):
    private_storage = forms.BooleanField(label='Nusxada shaxsiy ma’lumotlar borligini tushunaman va uni himoyalangan joyda saqlayman')


class SupportForm(forms.Form):
    reason = forms.CharField(label='Sabab va egasi qanday tasdiqlandi', min_length=10, max_length=500,
        widget=forms.Textarea(attrs={'rows': 3}), help_text='Faqat username yoki rasmning o‘zi egalik dalili emas.')
    verified = forms.BooleanField(label='Hisob egasini tekshirdim va aynan shu amalni so‘raganini tasdiqlayman')

    def __init__(self, *args, restore_email=False, **kwargs):
        super().__init__(*args, **kwargs)
        if restore_email:
            self.fields['email'] = forms.EmailField(label='Egasi tasdiqlangan email', max_length=254,
                help_text='Boshqa faol hisobda ishlatilayotgan emailni tanlamang. Eski va yangi email egaligini tekshiring.')


class ActiveFilter(admin.SimpleListFilter):
    title = 'Hisob holati'
    parameter_name = 'active'
    template = 'owner_console/filter.html'

    def lookups(self, request, model_admin):
        return [('yes', 'Faol'), ('no', 'Bloklangan')]

    def queryset(self, request, queryset):
        return queryset.filter(is_active=self.value() == 'yes') if self.value() in ('yes', 'no') else queryset


class PermanentDeletionForm(forms.Form):
    confirmation = forms.CharField(label='Tasdiqlash uchun username’ni kiriting', max_length=255)
    verified = forms.BooleanField(label='Hisob egasini tekshirdim va barcha ma’lumotlarini o‘chirishni aynan o‘zi so‘raganini tasdiqlayman',
        help_text='Faqat username yoki rasmning o‘zi yetarli emas. Egasi bilan ishonchli aloqa orqali tekshiring.')
    irreversible = forms.BooleanField(label='Bu amal qaytarilmasligini va ko‘rsatilgan bog‘liq yozuvlar ham o‘chishini tushunaman')


class RoleFilter(admin.SimpleListFilter):
    title = 'Hisob turi'
    parameter_name = 'role'
    template = 'owner_console/filter.html'

    def lookups(self, request, model_admin):
        return [('STUDENT', 'O‘quvchi'), ('TEACHER', 'Ustoz')]

    def queryset(self, request, queryset):
        return queryset.filter(profile__role=self.value()) if self.value() in ('STUDENT', 'TEACHER') else queryset


class AccountAdmin(admin.ModelAdmin):
    list_display = ['public_username', 'account_email', 'email_status', 'login_method', 'account_active', 'active_devices', 'registered_at']
    list_filter = [ActiveFilter, RoleFilter]
    search_fields = ['email', 'email_quarantine_records__original_email', 'profile__nickname', 'profile__name']
    list_per_page = 30
    readonly_fields = ['public_username', 'account_email', 'email_status', 'profile_name', 'profile_role', 'login_method', 'active_devices', 'account_active', 'registered_at']
    fields = readonly_fields
    actions = None
    change_form_template = 'owner_console/account_change.html'

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('profile', 'google_identity').prefetch_related('email_quarantine_records').annotate(
            device_count=Count('account_devices', filter=Q(account_devices__revoked_at__isnull=True), distinct=True))

    @admin.display(description='Username')
    def public_username(self, obj):
        profile = getattr(obj, 'profile', None)
        return f'@{profile.nickname}' if profile else 'Profil yo‘q'

    @admin.display(description='Ism')
    def profile_name(self, obj):
        return getattr(getattr(obj, 'profile', None), 'name', '')

    @admin.display(description='Hisob turi')
    def profile_role(self, obj):
        role = getattr(getattr(obj, 'profile', None), 'role', '')
        return {'STUDENT': 'O‘quvchi', 'TEACHER': 'Ustoz'}.get(role, '')

    @admin.display(description='Email', ordering='email')
    def account_email(self, obj):
        return obj.email or next((row.original_email for row in obj.email_quarantine_records.all() if not row.resolved_at), '—')

    @admin.display(description='Email holati')
    def email_status(self, obj):
        if getattr(getattr(obj, 'profile', None), 'is_deleted', False):
            return 'Hisob yopilgan. Saqlangan ma’lumotlarini butunlay o‘chirish mumkin.'
        record = next((row for row in obj.email_quarantine_records.all() if not row.resolved_at), None)
        if record:
            return 'Takroriy hisob: kirish yopilgan. Yozuvlar saqlangan.' + (f' Asosiy hisob ID: {record.primary_user_id}.' if record.primary_user_id else ' Egasi tekshirilishi kerak.')
        return 'Hisobga biriktirilgan' if obj.email else 'Email kiritilmagan'

    @admin.display(description='Faol', boolean=True, ordering='is_active')
    def account_active(self, obj):
        return obj.is_active

    @admin.display(description='Ro‘yxatdan o‘tgan', ordering='date_joined')
    def registered_at(self, obj):
        return obj.date_joined

    def changelist_view(self, request, extra_context=None):
        return super().changelist_view(request, {'title': 'Foydalanuvchi hisoblari', **(extra_context or {})})

    @admin.display(description='Kirish usuli')
    def login_method(self, obj):
        return 'Google' if hasattr(obj, 'google_identity') else 'Email va parol'

    @admin.display(description='Faol ulanishlar')
    def active_devices(self, obj):
        return obj.device_count

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def get_urls(self):
        return [path('<int:object_id>/permanent-delete/', self.admin_site.admin_view(self.permanent_delete), name='auth_user_permanent_delete'),
            path('<int:object_id>/support/<slug:operation>/', self.admin_site.admin_view(self.support),
            name='auth_user_support')] + super().get_urls()

    def change_view(self, request, object_id, form_url='', extra_context=None):
        obj = self.get_object(request, object_id)
        controls = []
        if obj and not owner_email(obj) and not obj.is_staff and not obj.is_superuser:
            options = [('devices', 'Eski ulanishlarni tugatish'),
                       ('disable' if obj.is_active else 'enable', 'Hisobni vaqtincha bloklash' if obj.is_active else 'Hisobni faollashtirish')]
            if quarantined(obj):
                options = [('devices', 'Eski ulanishlarni tugatish')]
                if hasattr(obj, 'google_identity') or not settings.GOOGLE_AUTH_ONLY:
                    options.insert(0, ('restore-email', 'Emailni tekshirib hisobni tiklash'))
            if not settings.GOOGLE_AUTH_ONLY and obj.is_active and password_allowed(obj):
                options.insert(0, ('reset', 'Parol tiklash havolasi'))
            controls = [(label, reverse('owner_console:auth_user_support', args=[obj.pk, operation])) for operation, label in options]
            controls.append(('Hisob va barcha ma’lumotlarni o‘chirish', reverse('owner_console:auth_user_permanent_delete', args=[obj.pk])))
        context = {'support_controls': controls, 'show_save': False, 'show_save_and_continue': False, 'show_save_and_add_another': False}
        return super().change_view(request, object_id, form_url, {**context, **(extra_context or {})})

    def permanent_delete(self, request, object_id):
        target = self.get_object(request, str(object_id))
        if not target:
            raise Http404
        try:
            ensure_deletable(request.user, target)
        except (PermissionError, AccountDeletionError):
            raise Http404 from None
        form = PermanentDeletionForm(request.POST or None)
        if request.method == 'POST' and form.is_valid():
            try:
                receipt = delete_account(request.user, target.pk, form.cleaned_data['confirmation'])
                return HttpResponseRedirect(reverse('owner_console:core_accountdeletion_change', args=[receipt.pk]))
            except AccountDeletionError as error:
                form.add_error(None, str(error))
            except get_user_model().DoesNotExist:
                raise Http404 from None
        request.current_app = self.admin_site.name
        counts = preview(target)
        return TemplateResponse(request, 'owner_console/permanent_delete.html', {
            **self.admin_site.each_context(request), 'title': 'Hisobni butunlay o‘chirish',
            'target_username': confirmation_for(target), 'target_email': self.account_email(target), 'form': form,
            'summary': [(LABELS[key], value) for key, value in counts.items() if value and key in LABELS],
            'has_chats': bool(counts['chats']), 'has_courses': bool(counts['courses']),
            'shared_avatar': bool(counts.get('shared_avatar_retained')),
            'back_url': reverse('owner_console:auth_user_change', args=[target.pk]),
        })

    def support(self, request, object_id, operation):
        if operation not in ('reset', 'devices', 'enable', 'disable', 'restore-email'):
            raise Http404
        target = self.get_object(request, str(object_id))
        if not target or owner_email(target) or target.is_staff or target.is_superuser:
            raise Http404
        titles = {'reset': 'Bir martalik parol tiklash havolasi', 'devices': 'Hisob ulanishlarini tugatish',
                  'enable': 'Hisobni faollashtirish', 'disable': 'Hisobni vaqtincha bloklash',
                  'restore-email': 'Saqlangan hisobni tekshirilgan email bilan tiklash'}
        form = SupportForm(request.POST or None, restore_email=operation == 'restore-email')
        reset_url = None
        if request.method == 'POST' and form.is_valid():
            try:
                with transaction.atomic():
                    user = get_user_model().objects.select_for_update().get(pk=target.pk)
                    if owner_email(user) or user.is_staff or user.is_superuser:
                        raise Http404
                    reason = form.cleaned_data['reason']
                    if operation == 'restore-email':
                        google = hasattr(user, 'google_identity')
                        if (settings.GOOGLE_AUTH_ONLY and not google) or not quarantined(user) or not Profile.objects.filter(user=user).exists():
                            raise ValueError('Bu hisobni bu usulda tiklab bo‘lmaydi.')
                        email = canonical_email(form.cleaned_data['email'])
                        if google and not EmailQuarantine.objects.filter(user=user, canonical_email=email, resolved_at__isnull=True).exists():
                            raise ValueError('Google hisobiga faqat Google tasdiqlagan avvalgi emailni qaytarish mumkin.')
                        if mailbox_accounts(email).exclude(pk=user.pk).exists():
                            raise ValueError('Bu email boshqa hisobga biriktirilgan. Avval egasini tekshirib, boshqa email tanlang.')
                        user.email = email
                        user.is_active = True
                        user.set_unusable_password()
                        user.save(update_fields=['email', 'is_active', 'password'])
                        EmailQuarantine.objects.filter(user=user, resolved_at__isnull=True).update(resolved_at=timezone.now())
                        EmailQuarantine.objects.filter(canonical_email=email, resolved_at__isnull=True).exclude(user=user).update(primary_user=user)
                        revoke_account_sessions(user)
                        detail = f'Takroriy hisob tekshirilgan email bilan tiklandi; {reason}'
                        if not google:
                            grant, reset_url = issue_reset(request.user, user, reason)
                            detail += f'; parol tiklash ruxsati #{grant.pk}'
                    elif operation == 'reset':
                        grant, reset_url = issue_reset(request.user, user, reason)
                        detail = f'Parol tiklash ruxsati #{grant.pk}; {reason}'
                    else:
                        if operation in ('devices', 'disable'):
                            revoke_account_sessions(user)
                        if operation in ('enable', 'disable'):
                            if operation == 'enable' and quarantined(user):
                                raise ValueError('Avval email egaligini tekshirib, hisobning emailini tiklang.')
                            if not Profile.objects.filter(user=user).exists():
                                raise ValueError('O‘chirilgan yoki yo‘q profilni bu yerdan faollashtirib bo‘lmaydi.')
                            user.is_active = operation == 'enable'
                            user.save(update_fields=['is_active'])
                        PasswordResetGrant.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
                        detail = f'{titles[operation]}; {reason}'
                    LogEntry.objects.log_actions(user_id=request.user.pk,
                        queryset=get_user_model().objects.filter(pk=user.pk), action_flag=CHANGE, change_message=detail)
                target = user
                if not reset_url:
                    self.message_user(request, 'Amal bajarildi. Hisobdagi yozuvlar va suhbatlar saqlanadi.', messages.SUCCESS)
                    return HttpResponseRedirect(reverse('owner_console:auth_user_change', args=[target.pk]))
            except ValueError as error:
                form.add_error(None, str(error))
            except IntegrityError:
                form.add_error(None, 'Bu email band. Hisob o‘zgartirilmadi; boshqa email bilan qayta tekshiring.')
        request.current_app = self.admin_site.name
        return TemplateResponse(request, 'owner_console/support.html', {
            **self.admin_site.each_context(request), 'title': titles[operation], 'target': target,
            'target_username': self.public_username(target), 'target_email': self.account_email(target), 'operation': operation, 'form': form,
            'reset_url': reset_url, 'opts': self.opts,
            'back_url': reverse('owner_console:auth_user_change', args=[target.pk]),
        })


class UsernameRuleForm(forms.ModelForm):
    class Meta:
        model = UsernameRule
        fields = ['term', 'kind', 'match', 'active']
        labels = {'term': 'Nom yoki so‘z', 'kind': 'Qoida turi', 'match': 'Moslik', 'active': 'Faol'}
        help_texts = {'term': 'Oddiy lotin harflari va raqamlarda yozing. Username’dagi ajratgich va asosiy raqamli almashtirishlar tekshiriladi.',
                     'match': '«Nom ichida» qoidasi oddiy ism yoki so‘zlarga ham tegishi mumkin. Qisqa, ko‘p ma’noli so‘zlarga «Aynan nom»ni tanlang.'}

    def clean_term(self):
        term = re.sub(r'[_-]', '', normalize_username(self.cleaned_data['term']))
        if not re.fullmatch(r'[a-z0-9]{3,40}', term):
            raise forms.ValidationError('3–40 ta lotin harfi yoki raqam kiriting.')
        return term


class UsernameRuleAdmin(admin.ModelAdmin):
    form = UsernameRuleForm
    list_display = ['term', 'kind', 'match', 'active']
    list_filter = ['kind', 'match', 'active']
    search_fields = ['term']
    list_per_page = 50

    def changelist_view(self, request, extra_context=None):
        return super().changelist_view(request, {'title': 'Username qoidalari', **(extra_context or {})})


class AccountDeletionAdmin(admin.ModelAdmin):
    list_display = ['id', 'deleted_user_id', 'status', 'created_at', 'requested_by']
    actions = None

    def changelist_view(self, request, extra_context=None):
        return super().changelist_view(request, {'title': 'Hisoblarni o‘chirish tarixi', **(extra_context or {})})

    @admin.display(description='Holati')
    def status(self, obj):
        return 'Yakunlangan' if obj.completed_at else 'Rasmni tozalash kutilmoqda'

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def get_urls(self):
        return [path('<int:object_id>/retry-files/', self.admin_site.admin_view(self.retry_files), name='core_accountdeletion_retry')] + super().get_urls()

    def retry_files(self, request, object_id):
        if request.method != 'POST':
            from django.http import HttpResponseNotAllowed
            return HttpResponseNotAllowed(['POST'])
        if not self.get_object(request, str(object_id)):
            raise Http404
        cleanup_file(object_id)
        return HttpResponseRedirect(reverse('owner_console:core_accountdeletion_change', args=[object_id]))

    def change_view(self, request, object_id, form_url='', extra_context=None):
        receipt = self.get_object(request, object_id)
        if not receipt:
            raise Http404
        request.current_app = self.admin_site.name
        return TemplateResponse(request, 'owner_console/deletion_receipt.html', {
            **self.admin_site.each_context(request), 'title': 'Hisobni o‘chirish natijasi', 'receipt': receipt,
            'summary': [(LABELS.get(key, key), value) for key, value in receipt.summary.items() if value and key in LABELS],
            'retry_url': reverse('owner_console:core_accountdeletion_retry', args=[receipt.pk]),
            'accounts_url': reverse('owner_console:auth_user_changelist'),
        })


owner_site.register(get_user_model(), AccountAdmin)
owner_site.register(UsernameRule, UsernameRuleAdmin)
owner_site.register(AccountDeletion, AccountDeletionAdmin)
