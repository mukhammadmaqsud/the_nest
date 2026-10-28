"""A server-rendered owner console; it is not part of the public SPA bundle."""
import re
from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from .auth_policy import password_allowed
from .devices import revoke_device
from .models import AccountDevice, PasswordResetGrant, Profile, UsernameRule
from .password_reset import issue_reset
from .owner_access import owner_email, verified_owner
from .username_policy import normalize_username


class OwnerSite(admin.AdminSite):
    site_header = 'AnorDesk boshqaruvi'
    site_title = 'AnorDesk — boshqaruv'
    index_title = 'Hisoblar va username qoidalari'
    site_url = '/app'
    index_template = 'owner_console/index.html'

    def has_permission(self, request):
        return request.user.is_staff and request.user.is_superuser and verified_owner(request.user)

    def get_app_list(self, request, app_label=None):
        apps = super().get_app_list(request, app_label)
        models = [model for app in apps for model in app['models']]
        for model in models:
            model['name'] = 'Foydalanuvchilar' if model['object_name'] == 'User' else 'Username qoidalari'
        return [{'name': 'Boshqaruv', 'app_label': 'anordesk', 'app_url': reverse('owner_console:index'), 'has_module_perms': True, 'models': models}] if models else []

    def login(self, request, extra_context=None):
        raise Http404

    def logout(self, request, extra_context=None):
        raise Http404

    def password_change(self, request, extra_context=None):
        raise Http404


owner_site = OwnerSite(name='owner_console')


class SupportForm(forms.Form):
    reason = forms.CharField(label='Sabab va egasi qanday tasdiqlandi', min_length=10, max_length=500,
        widget=forms.Textarea(attrs={'rows': 3}), help_text='Faqat username yoki rasmning o‘zi egalik dalili emas.')
    verified = forms.BooleanField(label='Hisob egasini tekshirdim va aynan shu amalni so‘raganini tasdiqlayman')


class ActiveFilter(admin.SimpleListFilter):
    title = 'Hisob holati'
    parameter_name = 'active'
    template = 'owner_console/filter.html'

    def lookups(self, request, model_admin):
        return [('yes', 'Faol'), ('no', 'Bloklangan')]

    def queryset(self, request, queryset):
        return queryset.filter(is_active=self.value() == 'yes') if self.value() in ('yes', 'no') else queryset


class RoleFilter(admin.SimpleListFilter):
    title = 'Hisob turi'
    parameter_name = 'role'
    template = 'owner_console/filter.html'

    def lookups(self, request, model_admin):
        return [('STUDENT', 'O‘quvchi'), ('TEACHER', 'Ustoz')]

    def queryset(self, request, queryset):
        return queryset.filter(profile__role=self.value()) if self.value() in ('STUDENT', 'TEACHER') else queryset


class AccountAdmin(admin.ModelAdmin):
    list_display = ['public_username', 'account_email', 'login_method', 'account_active', 'active_devices', 'registered_at']
    list_filter = [ActiveFilter, RoleFilter]
    search_fields = ['email', 'profile__nickname', 'profile__name']
    list_per_page = 30
    readonly_fields = ['public_username', 'account_email', 'profile_name', 'profile_role', 'login_method', 'active_devices', 'account_active', 'registered_at']
    fields = readonly_fields
    actions = None
    change_form_template = 'owner_console/account_change.html'

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('profile', 'google_identity').annotate(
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
        return obj.email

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
        return [path('<int:object_id>/support/<slug:operation>/', self.admin_site.admin_view(self.support),
            name='auth_user_support')] + super().get_urls()

    def change_view(self, request, object_id, form_url='', extra_context=None):
        obj = self.get_object(request, object_id)
        controls = []
        if obj and not owner_email(obj) and not obj.is_staff and not obj.is_superuser:
            options = [('devices', 'Eski ulanishlarni tugatish'),
                       ('disable' if obj.is_active else 'enable', 'Hisobni vaqtincha bloklash' if obj.is_active else 'Hisobni faollashtirish')]
            if not settings.GOOGLE_AUTH_ONLY and obj.is_active and password_allowed(obj):
                options.insert(0, ('reset', 'Parol tiklash havolasi'))
            controls = [(label, reverse('owner_console:auth_user_support', args=[obj.pk, operation])) for operation, label in options]
        context = {'support_controls': controls, 'show_save': False, 'show_save_and_continue': False, 'show_save_and_add_another': False}
        return super().change_view(request, object_id, form_url, {**context, **(extra_context or {})})

    def support(self, request, object_id, operation):
        if operation not in ('reset', 'devices', 'enable', 'disable'):
            raise Http404
        target = self.get_object(request, str(object_id))
        if not target or owner_email(target) or target.is_staff or target.is_superuser:
            raise Http404
        titles = {'reset': 'Bir martalik parol tiklash havolasi', 'devices': 'Hisob ulanishlarini tugatish',
                  'enable': 'Hisobni faollashtirish', 'disable': 'Hisobni vaqtincha bloklash'}
        form = SupportForm(request.POST or None)
        reset_url = None
        if request.method == 'POST' and form.is_valid():
            try:
                with transaction.atomic():
                    user = get_user_model().objects.select_for_update().get(pk=target.pk)
                    if owner_email(user) or user.is_staff or user.is_superuser:
                        raise Http404
                    reason = form.cleaned_data['reason']
                    if operation == 'reset':
                        grant, reset_url = issue_reset(request.user, user, reason)
                        detail = f'Parol tiklash ruxsati #{grant.pk}; {reason}'
                    else:
                        if operation in ('devices', 'disable'):
                            for device in AccountDevice.objects.filter(user=user, revoked_at__isnull=True):
                                revoke_device(device)
                        if operation in ('enable', 'disable'):
                            if not Profile.objects.filter(user=user).exists():
                                raise ValueError('O‘chirilgan yoki yo‘q profilni bu yerdan faollashtirib bo‘lmaydi.')
                            user.is_active = operation == 'enable'
                            user.save(update_fields=['is_active'])
                        PasswordResetGrant.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
                        detail = f'{titles[operation]}; {reason}'
                    LogEntry.objects.log_actions(user_id=request.user.pk,
                        queryset=get_user_model().objects.filter(pk=user.pk), action_flag=CHANGE, change_message=detail)
                if not reset_url:
                    self.message_user(request, 'Amal bajarildi. Hisobdagi yozuvlar va suhbatlar saqlanadi.', messages.SUCCESS)
                    return HttpResponseRedirect(reverse('owner_console:auth_user_change', args=[target.pk]))
            except ValueError as error:
                form.add_error(None, str(error))
        request.current_app = self.admin_site.name
        return TemplateResponse(request, 'owner_console/support.html', {
            **self.admin_site.each_context(request), 'title': titles[operation], 'target': target,
            'target_username': self.public_username(target), 'operation': operation, 'form': form,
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


owner_site.register(get_user_model(), AccountAdmin)
owner_site.register(UsernameRule, UsernameRuleAdmin)
