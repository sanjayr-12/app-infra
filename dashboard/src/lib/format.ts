export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) {
    return isoDate;
  }
  const diffSeconds = Math.round((timestamp - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 60) {
    return "just now";
  }
  const minutes = Math.round(diffSeconds / 60);
  if (Math.abs(minutes) < 60) {
    return minutes < 0 ? `${Math.abs(minutes)}m ago` : `in ${minutes}m`;
  }
  const hours = Math.round(diffSeconds / 3600);
  if (Math.abs(hours) < 24) {
    return hours < 0 ? `${Math.abs(hours)}h ago` : `in ${hours}h`;
  }
  const days = Math.round(diffSeconds / 86400);
  if (Math.abs(days) < 30) {
    return days < 0 ? `${Math.abs(days)}d ago` : `in ${days}d`;
  }
  return new Date(timestamp).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) {
    return isoDate;
  }
  return new Date(timestamp).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortSha(sha: string | undefined, length = 7): string {
  if (!sha) {
    return "unknown";
  }
  return sha.length > length ? sha.slice(0, length) : sha;
}
