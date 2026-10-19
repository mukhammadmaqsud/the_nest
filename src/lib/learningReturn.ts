const key = 'anordesk-learning-return';

export function rememberLearningReturn(path: string | null) {
  if (path && /^\/(?:app\/)?marketplace\/[1-9]\d{0,17}$/.test(path)) {
    try {
      sessionStorage.setItem(key, path);
    } catch {
      /* Login still succeeds without browser storage. */
    }
  }
}

export function learningReturn(): string | null {
  try {
    const path = sessionStorage.getItem(key);
    return path && /^\/(?:app\/)?marketplace\/[1-9]\d{0,17}$/.test(path) ? path : null;
  } catch {
    return null;
  }
}

export function clearLearningReturn() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Optional return path. */
  }
}
