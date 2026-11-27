from django.conf import settings
from django.conf.urls.static import static
from django.urls import path
from core import views, google_auth
from core import ruby_ai
from core import ruby_history
from core import norpad_trash
from core import device_views
from core import device_recovery
from core import password_reset
from core.owner_admin import owner_site
from courses import views as course_views
from courses import api_views as learning
from messaging import views as messenger
from messaging import contacts as address_book
from core.health import health
from classroom.urls import teacher_urlpatterns as classroom_teacher_urls, student_urlpatterns as classroom_student_urls

urlpatterns = [
    path('healthz/', health, name='health'),
    path('api/auth/owner-console/', owner_site.urls),
    path('api/norpad/trash/', norpad_trash.trash),
    path('api/norpad/trash/move/', norpad_trash.move),
    path('api/norpad/trash/empty/', norpad_trash.empty),
    path('api/norpad/trash/<int:archive_id>/', norpad_trash.item),
    path('api/ruddy/config/', ruby_ai.config),
    path('api/ruddy/study/', ruby_ai.study),
    path('api/ruddy/conversations/', ruby_history.conversations),
    path('api/ruddy/conversations/<uuid:conversation_id>/', ruby_history.conversation),
    # Compatibility: share views, ownership checks and rate limits.
    path('api/ruby/config/', ruby_ai.config),
    path('api/ruby/study/', ruby_ai.study),
    path('api/ruby/conversations/', ruby_history.conversations),
    path('api/ruby/conversations/<uuid:conversation_id>/', ruby_history.conversation),
    path('media/avatars/<str:filename>', views.legacy_avatar),
    path('api/messenger/config/', messenger.config),
    path('api/messenger/inbox/', messenger.inbox),
    path('api/messenger/action/', messenger.action),
    path('api/messenger/conversations/<int:conversation_id>/history/', messenger.conversation_history),
    path('api/messenger/people/', messenger.people),
    path('api/messenger/relationship/<int:user_id>/', messenger.relationship),
    path('api/messenger/contacts/', address_book.contacts),
    path('api/messenger/contacts/<int:user_id>/', address_book.contact),
    path('api/messenger/blocks/', address_book.blocks),
    path('api/messenger/blocks/<int:user_id>/', address_book.block),
    path('api/auth/google/config/', google_auth.config),
    path('api/auth/google/start/', google_auth.start),
    path('api/auth/google/callback/', google_auth.callback),
    path('api/auth/csrf/', views.csrf),
    path('api/auth/register/', views.register),
    path('api/auth/login/', views.login),
    path('api/auth/refresh/', views.refresh),
    path('api/auth/logout/', views.logout),
    path('api/auth/password-reset/', password_reset.pending),
    path('api/auth/password-reset/confirm/', password_reset.confirm),
    path('api/auth/devices/recovery/', device_recovery.pending),
    path('api/auth/devices/recovery/confirm/', device_recovery.confirm),
    path('api/account/devices/', device_views.devices),
    path('api/account/devices/<uuid:device_id>/', device_views.remove),
    path('api/account/devices/<uuid:device_id>/primary/', device_views.primary),
    path('api/me/', views.me),
    path('api/me/consents/', views.consents),
    path('api/profiles/<slug:nickname>/', views.public_profile),
    path('api/site/flags/', views.site_flags),
    path('api/workspace/', views.workspace),
    path('api/workspace/revision/', views.workspace_revision),
    path('api/learning/recent/', course_views.recent_learning),
    path('api/catalog/courses/', learning.catalog),
    path('api/catalog/courses/<int:course_id>/', learning.catalog_detail),
    path('api/catalog/courses/<int:course_id>/enroll/', learning.enroll),
    path('api/catalog/courses/join-code/', learning.join_by_code),
    path('api/teacher/courses/applications/', learning.teacher_applications),
    path('api/teacher/courses/applications/<int:application_id>/decide/', learning.teacher_application_decision),
    path('api/teacher/courses/', learning.teacher_courses),
    path('api/teacher/courses/<int:course_id>/', learning.teacher_course),
    path('api/teacher/courses/<int:course_id>/publication/', learning.publication),
    path('api/teacher/courses/<int:course_id>/sections/', learning.teacher_section),
    path('api/teacher/courses/<int:course_id>/sections/<int:section_id>/', learning.teacher_section),
    path('api/teacher/courses/<int:course_id>/sections/<int:section_id>/lessons/', learning.teacher_lesson),
    path('api/teacher/courses/<int:course_id>/sections/<int:section_id>/lessons/<int:lesson_id>/', learning.teacher_lesson),
    path('api/learning/courses/', learning.my_courses),
    path('api/learning/courses/<int:course_id>/', learning.course_viewer),
    path('api/learning/courses/<int:course_id>/lessons/<int:lesson_id>/', course_views.workspace_lesson),
    path('api/learning/courses/<int:course_id>/lessons/<int:lesson_id>/progress/', learning.progress),
    path('api/learning/courses/<int:course_id>/lessons/<int:lesson_id>/questions/', learning.questions),
    path('api/learning/courses/<int:course_id>/lessons/<int:lesson_id>/questions/<int:question_id>/replies/', learning.replies),
] + classroom_teacher_urls + classroom_student_urls + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
