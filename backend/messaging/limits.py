"""One action budget for both live and HTTP transports."""
from core.request_limits import consume, directory_budget


def action_allowed(user_id, action):
    maximum = 10 if action == 'contactRequest' else 30 if action == 'open' else 60 if action == 'send' else 120
    budgets = [(f'messenger:{user_id}:all', 180, 60), (f'messenger:{user_id}:{action}', maximum, 60)]
    if action == 'search':
        budgets.append(directory_budget(user_id))
    return not consume(budgets)
