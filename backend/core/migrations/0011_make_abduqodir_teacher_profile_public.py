from django.db import migrations


def make_requested_teacher_public(apps, schema_editor):
    Profile = apps.get_model('core', 'Profile')
    Profile.objects.using(schema_editor.connection.alias).filter(
        nickname='abduqodir', role='TEACHER', is_deleted=False, user__is_active=True,
    ).update(is_public=True)


class Migration(migrations.Migration):
    dependencies = [('core', '0010_alter_profile_is_public')]

    operations = [
        # One-time account change; rollback must not undo later privacy choices.
        migrations.RunPython(make_requested_teacher_public, migrations.RunPython.noop),
    ]
