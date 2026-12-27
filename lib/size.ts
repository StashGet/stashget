export function size(n: number) {
  if (n < 0) return "Unknown";
  const i = Math.min(4, Math.floor(Math.log2(Math.max(n, 1)) / 10));
  return +(n / 1024 ** i).toFixed(1) + " " + ["B", "KB", "MB", "GB", "TB"][i];
}
