"""Account-scoped access to the note/notebook archives already saved on deletion."""
from copy import deepcopy
import json
from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.db.models.fields.json import KeyTextTransform
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from .models import Workspace, WorkspaceArchive
from .views import require_csrf
from .workspace_schema import canonical_workspace
from .workspace_validation import validate_workspace, valid_notebook_color


class TrashThrottle(UserRateThrottle):
    scope = 'norpad_trash'
    rate = '60/min'


def candidates(workspace):
    """Only the latest version, even when a later version was restored/discarded."""
    all_rows = WorkspaceArchive.objects.all_with_deleted().filter(workspace=workspace)
    latest = WorkspaceArchive.objects.filter(workspace=workspace, kind__in=['NOTE', 'NOTEBOOK']).annotate(
        superseded=Exists(all_rows.filter(kind=OuterRef('kind'), object_id=OuterRef('object_id'), pk__gt=OuterRef('pk'))),
    ).filter(superseded=False)
    pad = canonical_workspace(workspace.data).get('norpad', {})
    notes = [note['id'] for note in pad.get('notes', [])]
    books = [book['id'] for book in pad.get('notebooks', [])]
    return latest.exclude(Q(kind='NOTE', object_id__in=notes) | Q(kind='NOTEBOOK', object_id__in=books))


def roots(workspace):
    latest = candidates(workspace)
    books = latest.filter(kind='NOTEBOOK')
    return latest.annotate(parent_id=KeyTextTransform('notebookId', 'payload')).annotate(
        grouped=Exists(books.filter(object_id=OuterRef('parent_id'), source_revision=OuterRef('source_revision'))),
    ).filter(Q(kind='NOTEBOOK') | Q(grouped=False))


@api_view(['GET'])
@throttle_classes([TrashThrottle])
def trash(request):
    before = request.query_params.get('before')
    if before is not None and (not before.isascii() or not before.isdigit() or len(before) > 18):
        return Response({'detail': 'Invalid cursor.'}, status=400)
    with transaction.atomic():
        workspace = Workspace.objects.select_for_update().filter(user=request.user).first()
        if not workspace:
            return Response(status=404)
        entries = roots(workspace)
        total = entries.count()
        if before:
            entries = entries.filter(pk__lt=int(before))
        rows = list(entries.order_by('-pk').values('id', 'kind', 'object_id', 'archived_at', title=KeyTextTransform('title', 'payload'))[:101])
        response = Response({'items': [{'id': row['id'], 'kind': row['kind'], 'title': row['title'] or '',
                                        'deletedAt': row['archived_at'].isoformat()} for row in rows[:100]],
                             'count': total, 'next': rows[99]['id'] if len(rows) > 100 else None, 'revision': workspace.revision})
    response['Cache-Control'] = 'private, no-store'
    return response


def restored_payload(row, book_ids):
    payload = row.payload
    date = int(row.archived_at.timestamp() * 1000)
    result = {'id': row.object_id, 'title': payload.get('title', ''), 'createdAt': payload.get('createdAt', date)}
    if row.kind == 'NOTE':
        parent = payload.get('notebookId')
        result.update(content=payload.get('content', ''), notebookId=parent if parent in book_ids else None,
                      updatedAt=payload.get('updatedAt', date))
    if valid_notebook_color(payload.get('color')):
        result['color'] = payload['color']
    return result


@api_view(['POST', 'DELETE'])
@throttle_classes([TrashThrottle])
@require_csrf
def item(request, archive_id):
    if not isinstance(request.data, dict) or set(request.data) != {'revision'} or type(request.data['revision']) is not int:
        return Response({'detail': 'Invalid restore request.'}, status=400)
    with transaction.atomic():
        workspace = Workspace.objects.select_for_update().filter(user=request.user).first()
        if not workspace:
            return Response(status=404)
        if request.data['revision'] != workspace.revision:
            return Response({'detail': 'Workspace changed on another device. Reload to continue.'}, status=409)
        row = roots(workspace).filter(pk=archive_id).first()
        if not row:
            return Response({'detail': 'This item is no longer in your trash.'}, status=404)
        selected = [row]
        if row.kind == 'NOTEBOOK':
            selected += list(candidates(workspace).filter(kind='NOTE', source_revision=row.source_revision, payload__notebookId=row.object_id).order_by('pk'))
        if request.method == 'DELETE':
            # Remove every archived version of these trashed objects, never live data or timer history.
            ids = Q(pk__in=[])
            for kind in ('NOTE', 'NOTEBOOK'):
                ids |= Q(kind=kind, object_id__in=[entry.object_id for entry in selected if entry.kind == kind])
            WorkspaceArchive.objects.all_with_deleted().filter(workspace=workspace).filter(ids).hard_delete()
        else:
            data = deepcopy(canonical_workspace(workspace.data))
            pad = data.setdefault('norpad', {})
            pad.setdefault('notebooks', [])
            pad.setdefault('notes', [])
            book_ids = {book['id'] for book in pad['notebooks']}
            if row.kind == 'NOTEBOOK':
                pad['notebooks'].append(restored_payload(row, book_ids))
                book_ids.add(row.object_id)
            for entry in selected:
                if entry.kind == 'NOTE':
                    pad['notes'].append(restored_payload(entry, book_ids))
            if len(json.dumps(data)) > 10 * 1024 * 1024:
                return Response({'detail': 'Workspace is oversized.'}, status=400)
            validate_workspace(data)
            workspace.data = data
            WorkspaceArchive.objects.filter(pk__in=[entry.pk for entry in selected]).delete()
        workspace.revision += 1
        workspace.save()
        response = Response({'revision': workspace.revision})
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['DELETE'])
@throttle_classes([TrashThrottle])
@require_csrf
def empty(request):
    if not isinstance(request.data, dict) or set(request.data) != {'revision'} or type(request.data['revision']) is not int:
        return Response({'detail': 'Invalid trash request.'}, status=400)
    with transaction.atomic():
        workspace = Workspace.objects.select_for_update().filter(user=request.user).first()
        if not workspace:
            return Response(status=404)
        if request.data['revision'] != workspace.revision:
            return Response({'detail': 'Workspace changed on another device. Reload to continue.'}, status=409)
        # All pages, including children hidden under a trashed notebook. Live IDs
        # are excluded by candidates(); only these objects' archive versions go.
        selected = list(candidates(workspace).values_list('kind', 'object_id'))
        if selected:
            ids = Q(pk__in=[])
            for kind in ('NOTE', 'NOTEBOOK'):
                ids |= Q(kind=kind, object_id__in=[object_id for entry_kind, object_id in selected if entry_kind == kind])
            WorkspaceArchive.objects.all_with_deleted().filter(workspace=workspace).filter(ids).hard_delete()
            workspace.revision += 1
            workspace.save()
        response = Response({'revision': workspace.revision})
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['POST'])
@throttle_classes([TrashThrottle])
@require_csrf
def move(request):
    body = request.data
    if not isinstance(body, dict) or set(body) != {'revision', 'kind', 'objectId'} or type(body['revision']) is not int or body['kind'] not in ('NOTE', 'NOTEBOOK') or not isinstance(body['objectId'], str):
        return Response({'detail': 'Invalid trash request.'}, status=400)
    with transaction.atomic():
        workspace = Workspace.objects.select_for_update().filter(user=request.user).first()
        if not workspace:
            return Response(status=404)
        if workspace.revision != body['revision']:
            return Response({'detail': 'Workspace changed on another device. Reload to continue.'}, status=409)
        data = deepcopy(canonical_workspace(workspace.data))
        pad = data.get('norpad', {})
        key = 'notes' if body['kind'] == 'NOTE' else 'notebooks'
        if not any(entry['id'] == body['objectId'] for entry in pad.get(key, [])):
            return Response(status=404)
        pad[key] = [entry for entry in pad[key] if entry['id'] != body['objectId']]
        if key == 'notebooks':
            pad['notes'] = [note for note in pad.get('notes', []) if note.get('notebookId') != body['objectId']]
            if pad.get('activeNotebookId') == body['objectId']:
                pad['activeNotebookId'] = None
        if not any(note['id'] == pad.get('activeNoteId') for note in pad.get('notes', [])):
            pad['activeNoteId'] = None
        workspace.archive_removed_content(data)
        workspace.data = data
        workspace.revision += 1
        workspace.save()
        response = Response({'revision': workspace.revision})
    response['Cache-Control'] = 'private, no-store'
    return response
