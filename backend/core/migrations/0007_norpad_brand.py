from copy import deepcopy
from django.db import migrations
from django.utils import timezone


def rebrand_workspace(apps, schema_editor):
    from core.workspace_schema import canonical_workspace, LEGACY_GUIDE_ID
    Workspace = apps.get_model('core', 'Workspace')
    for workspace in Workspace.objects.iterator(chunk_size=100):
        previous = workspace.data or {}
        data = canonical_workspace(deepcopy(previous))
        pad = data.get('norpad', {})
        if isinstance(pad, dict):
            notebooks = pad.get('notebooks', [])
            notes = pad.get('notes', [])
            for notebook in notebooks if isinstance(notebooks, list) else []:
                if isinstance(notebook, dict) and notebook.get('id') == LEGACY_GUIDE_ID:
                    notebook['id'] = 'norpad-guide-v1'
            for note in notes if isinstance(notes, list) else []:
                if isinstance(note, dict) and note.get('notebookId') == LEGACY_GUIDE_ID:
                    note['notebookId'] = 'norpad-guide-v1'
            if pad.get('activeNotebookId') == LEGACY_GUIDE_ID:
                pad['activeNotebookId'] = 'norpad-guide-v1'
        if data != previous:
            workspace.data = data
            workspace.revision += 1
            workspace.updated_at = timezone.now()
            workspace.save(update_fields=['data', 'revision', 'updated_at'])


class Migration(migrations.Migration):
    dependencies = [('core', '0006_googleidentity')]
    operations = [migrations.RunPython(rebrand_workspace, migrations.RunPython.noop)]
