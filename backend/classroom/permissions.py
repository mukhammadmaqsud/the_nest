from rest_framework.permissions import BasePermission
from core.models import Profile


class IsTeacher(BasePermission):
    """
    Allows access only to authenticated users who are teachers or staff members.
    """
    message = "Ushbu amalni bajarish uchun faqat ustoz hisobiga ruxsat berilgan."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or user.is_superuser:
            return True
        return Profile.objects.filter(user=user, role='TEACHER').exists()


class IsGroupOwner(BasePermission):
    """
    Object-level permission ensuring a teacher can only mutate their own groups and assignments.
    """
    message = "Sizda faqat o'zingizning guruhlaringiz va vazifalaringizni boshqarish ruxsati bor."

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.is_staff or user.is_superuser:
            return True
        
        # If obj is a StudyGroup
        if hasattr(obj, 'teacher'):
            return obj.teacher_id == user.pk
        
        # If obj is an Assignment
        if hasattr(obj, 'group') and hasattr(obj.group, 'teacher'):
            return obj.group.teacher_id == user.pk

        # If obj is a GroupMembership
        if hasattr(obj, 'group') and hasattr(obj.group, 'teacher'):
            return obj.group.teacher_id == user.pk

        # If obj is a Submission
        if hasattr(obj, 'assignment') and hasattr(obj.assignment, 'teacher'):
            return obj.assignment.teacher_id == user.pk

        return False
