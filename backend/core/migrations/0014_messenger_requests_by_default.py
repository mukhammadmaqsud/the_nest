from django.db import migrations, models


def require_requests(apps, schema_editor):
    apps.get_model('core', 'Profile')._base_manager.filter(message_policy='everyone').update(message_policy='requests')


class Migration(migrations.Migration):
    dependencies = [('core', '0013_profile_message_policy_profile_phone_number_and_more')]
    operations = [
        migrations.RunPython(require_requests, migrations.RunPython.noop),
        migrations.AlterField(model_name='profile', name='message_policy',
                              field=models.CharField(choices=[('requests', 'requests'), ('contacts', 'contacts')], default='requests', max_length=8)),
    ]
