"""Validate saved snapshots before they can hydrate the frontend stores."""
from datetime import date
import math
import re
from rest_framework import serializers


def valid_notebook_color(value):
    return isinstance(value, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', value) is not None


def validate_workspace(data):
    def fail():
        raise serializers.ValidationError('Invalid workspace structure.')

    def obj(value, allowed=None):
        if not isinstance(value, dict) or (allowed is not None and set(value) - set(allowed)):
            fail()

    def text(value, limit):
        if not isinstance(value, str) or len(value) > limit:
            fail()

    def number(value, low=0, high=10**15, integer=False):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high or (integer and not isinstance(value, int)):
            fail()

    obj(data, ['norpad', 'timer'])
    pad = data.get('norpad', {})
    timer = data.get('timer', {})
    obj(pad, ['notes', 'notebooks', 'activeNoteId', 'activeNotebookId', 'onboardingVersion'])
    if 'onboardingVersion' in pad:
        number(pad['onboardingVersion'], 0, 1000, integer=True)
    obj(timer, ['sessionDay', 'mode', 'isRunning', 'hasStarted', 'task', 'settings', 'remainingMs', 'deadline', 'timeLeft', 'pomodoroCount', 'dailyTotals', 'history', 'dailyGoalMinutes'])
    if 'sessionDay' in timer:
        value = timer['sessionDay']
        if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
            fail()
        try:
            date.fromisoformat(value)
        except ValueError:
            fail()
    for key in ['activeNoteId', 'activeNotebookId']:
        if pad.get(key) is not None:
            text(pad[key], 200)
    for key in ['notes', 'notebooks']:
        entries = pad.get(key, [])
        if not isinstance(entries, list):
            fail()
        ids = set()
        for entry in entries:
            obj(entry, ['id', 'title', 'createdAt', 'color'] + (['content', 'notebookId', 'updatedAt'] if key == 'notes' else []))
            if 'color' in entry and not valid_notebook_color(entry['color']):
                fail()
            text(entry.get('id'), 200)
            if not entry['id'] or entry['id'] in ids:
                fail()
            ids.add(entry['id'])
            for field, limit in [('title', 10000), ('content', 10 * 1024 * 1024)]:
                if field in entry:
                    text(entry[field], limit)
            if entry.get('notebookId') is not None:
                text(entry['notebookId'], 200)
            for field in ['createdAt', 'updatedAt']:
                if field in entry:
                    number(entry[field])
    if 'mode' in timer and timer['mode'] not in ['pomodoro', 'shortBreak', 'longBreak']:
        fail()
    for key in ['isRunning', 'hasStarted']:
        if key in timer and not isinstance(timer[key], bool):
            fail()
    if 'task' in timer:
        text(timer['task'], 160)
    if 'settings' in timer:
        obj(timer['settings'], ['pomodoro', 'shortBreak', 'longBreak'])
        for value in timer['settings'].values():
            number(value, 60, 10800, integer=True)
    for key, low, high in [('remainingMs', 0, 10800000), ('timeLeft', 0, 10800), ('pomodoroCount', 0, 4), ('dailyGoalMinutes', 15, 960)]:
        if key in timer:
            number(timer[key], low, high)
    if timer.get('deadline') is not None:
        number(timer['deadline'])
    if timer.get('isRunning') and (timer.get('deadline') is None or not timer.get('hasStarted')):
        fail()
    history = timer.get('history', [])
    if not isinstance(history, list):
        fail()
    for session in history:
        obj(session, ['id', 'task', 'focusSeconds', 'completedAt'])
        number(session.get('focusSeconds'), 0, 10800, integer=True)
        if 'id' in session:
            text(session['id'], 200)
        if 'task' in session:
            text(session['task'], 160)
        if 'completedAt' in session:
            number(session['completedAt'])
    totals = timer.get('dailyTotals', {})
    obj(totals)
    for day, value in totals.items():
        text(day, 10)
        obj(value, ['focusSeconds', 'completedSessions'])
        for field in ['focusSeconds', 'completedSessions']:
            number(value.get(field), integer=True)
