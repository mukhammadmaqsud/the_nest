from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
from django.db import migrations, models


def catalog_index():
    return GinIndex(
        SearchVector('title', 'summary', config='simple'),
        condition=models.Q(status='PUBLISHED'), name='course_search_idx',
    )


def add_search_index(apps, schema_editor):
    if schema_editor.connection.vendor == 'postgresql':
        schema_editor.add_index(apps.get_model('courses', 'Course'), catalog_index())


def remove_search_index(apps, schema_editor):
    if schema_editor.connection.vendor == 'postgresql':
        schema_editor.remove_index(apps.get_model('courses', 'Course'), catalog_index())


class Migration(migrations.Migration):
    dependencies = [('courses', '0001_initial')]
    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.RunPython(add_search_index, remove_search_index)],
            state_operations=[migrations.AddIndex(model_name='course', index=catalog_index())],
        ),
    ]
