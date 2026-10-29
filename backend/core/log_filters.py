import logging


class ExpectedTrafficRejection(logging.Filter):
    """Expected backpressure must not turn a request flood into an error-log flood."""
    def filter(self, record):
        status = getattr(record, 'status_code', None)
        if status in (429, 413, 414):
            return False
        return not (status == 503 and getattr(getattr(record, 'request', None), '_rate_busy', False))
