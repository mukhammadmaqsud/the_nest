export interface ProgressSnapshot {
  revision: number;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
}

export function mergeProgress(local: ProgressSnapshot, remote: ProgressSnapshot): ProgressSnapshot {
  return {
    revision: remote.revision,
    positionSeconds: Math.max(local.positionSeconds, remote.positionSeconds),
    durationSeconds: remote.durationSeconds || local.durationSeconds,
    completed: local.completed || remote.completed,
  };
}
