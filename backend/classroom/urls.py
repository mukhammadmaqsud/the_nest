from django.urls import path
from .views import (
    TeacherDashboardView,
    TeacherGroupListCreateView,
    TeacherGroupDetailView,
    TeacherGroupStudentsView,
    TeacherGroupStudentRemoveView,
    TeacherTaskListCreateView,
    TeacherTaskDetailView,
    TeacherTaskSubmissionsView,
    TeacherSubmissionGradeView,
    TeacherGroupAnalyticsView,
    StudentGroupJoinView,
    StudentGroupListView,
    StudentGroupTaskListView,
    StudentTaskSubmitView,
)

teacher_urlpatterns = [
    path('api/teacher/dashboard/', TeacherDashboardView.as_view(), name='teacher_dashboard'),
    path('api/teacher/groups/', TeacherGroupListCreateView.as_view(), name='teacher_groups'),
    path('api/teacher/groups/<int:pk>/', TeacherGroupDetailView.as_view(), name='teacher_group_detail'),
    path('api/teacher/groups/<int:group_id>/students/', TeacherGroupStudentsView.as_view(), name='teacher_group_students'),
    path('api/teacher/groups/<int:group_id>/students/<int:student_id>/', TeacherGroupStudentRemoveView.as_view(), name='teacher_group_student_remove'),
    path('api/teacher/groups/<int:group_id>/tasks/', TeacherTaskListCreateView.as_view(), name='teacher_tasks'),
    path('api/teacher/groups/<int:group_id>/tasks/<int:pk>/', TeacherTaskDetailView.as_view(), name='teacher_task_detail'),
    path('api/teacher/groups/<int:group_id>/tasks/<int:task_id>/submissions/', TeacherTaskSubmissionsView.as_view(), name='teacher_task_submissions'),
    path('api/teacher/groups/<int:group_id>/tasks/<int:task_id>/submissions/<int:submission_id>/grade/', TeacherSubmissionGradeView.as_view(), name='teacher_submission_grade'),
    path('api/teacher/groups/<int:group_id>/analytics/', TeacherGroupAnalyticsView.as_view(), name='teacher_group_analytics'),
]

student_urlpatterns = [
    path('api/student/groups/join/', StudentGroupJoinView.as_view(), name='student_group_join'),
    path('api/student/groups/', StudentGroupListView.as_view(), name='student_groups'),
    path('api/student/groups/<int:group_id>/tasks/', StudentGroupTaskListView.as_view(), name='student_group_tasks'),
    path('api/student/groups/<int:group_id>/tasks/<int:task_id>/submit/', StudentTaskSubmitView.as_view(), name='student_task_submit'),
]
