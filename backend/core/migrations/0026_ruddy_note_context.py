from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('core', '0025_durable_ruddy_minute_limit')]

    operations = [
        migrations.AddField(
            model_name='rubystudyturn', name='note_context',
            field=models.JSONField(blank=True, default=None, null=True),
        ),
    ]
