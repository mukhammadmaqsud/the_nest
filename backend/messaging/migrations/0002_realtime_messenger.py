from django.conf import settings
from django.core.validators import MaxLengthValidator
from django.db import migrations, models
import django.db.models.deletion


def canonical_members(apps, schema_editor):
    Conversation = apps.get_model('messaging', 'DirectConversation')
    Message = apps.get_model('messaging', 'Message')
    alias = schema_editor.connection.alias
    for conversation in Conversation.objects.using(alias).iterator(chunk_size=200):
        conversation.member_one_id, conversation.member_two_id = sorted((conversation.member_one_id, conversation.member_two_id))
        conversation.last_message_id = Message.objects.using(alias).filter(conversation_id=conversation.pk).order_by('-id').values_list('id', flat=True).first()
        conversation.save(using=alias, update_fields=['member_one', 'member_two', 'last_message'])


class Migration(migrations.Migration):
    dependencies = [('messaging', '0001_initial')]
    operations = [
        migrations.RemoveConstraint('directconversation', 'dm_student_teacher_uniq'),
        migrations.RemoveConstraint('directconversation', 'dm_distinct_members'),
        migrations.RemoveIndex('directconversation', 'dm_student_inbox_idx'),
        migrations.RemoveIndex('directconversation', 'dm_teacher_inbox_idx'),
        migrations.RenameField('directconversation', 'student', 'member_one'),
        migrations.RenameField('directconversation', 'teacher', 'member_two'),
        migrations.AlterField('directconversation', 'member_one', models.ForeignKey(db_index=False, on_delete=django.db.models.deletion.PROTECT, related_name='first_conversations', to=settings.AUTH_USER_MODEL)),
        migrations.AlterField('directconversation', 'member_two', models.ForeignKey(db_index=False, on_delete=django.db.models.deletion.PROTECT, related_name='second_conversations', to=settings.AUTH_USER_MODEL)),
        migrations.AddField('directconversation', 'version', models.PositiveBigIntegerField(default=0)),
        migrations.AddField('directconversation', 'read_one', models.PositiveBigIntegerField(default=0)),
        migrations.AddField('directconversation', 'read_two', models.PositiveBigIntegerField(default=0)),
        migrations.AddField('directconversation', 'pinned_message', models.ForeignKey(null=True, blank=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='messaging.message')),
        migrations.AddField('directconversation', 'last_message', models.ForeignKey(null=True, blank=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='messaging.message')),
        migrations.RunPython(canonical_members),
        migrations.AddIndex('directconversation', models.Index(fields=['member_one', '-last_activity_at', '-id'], name='dm_first_inbox_idx')),
        migrations.AddIndex('directconversation', models.Index(fields=['member_two', '-last_activity_at', '-id'], name='dm_second_inbox_idx')),
        migrations.AddConstraint('directconversation', models.UniqueConstraint(fields=['member_one', 'member_two'], name='dm_members_uniq')),
        migrations.AddConstraint('directconversation', models.CheckConstraint(condition=models.Q(member_one__lt=models.F('member_two')), name='dm_ordered_members')),
        migrations.RemoveConstraint('message', 'dm_message_body_nonempty'),
        migrations.AlterField('message', 'body', models.TextField(blank=True, max_length=4000, validators=[MaxLengthValidator(4000)])),
        migrations.AddField('message', 'sticker', models.CharField(blank=True, max_length=24, choices=[(value, value) for value in ('anor-wave', 'study-star', 'coffee-break', 'well-done')])),
        migrations.AddField('message', 'deleted_at', models.DateTimeField(blank=True, null=True)),
        migrations.AddConstraint('message', models.CheckConstraint(condition=(
            models.Q(deleted_at__isnull=False, body='', sticker='') |
            (models.Q(deleted_at__isnull=True) & ((models.Q(sticker='') & ~models.Q(body='')) | models.Q(body='', sticker__in=('anor-wave', 'study-star', 'coffee-break', 'well-done'))))
        ), name='dm_message_content')),
    ]
