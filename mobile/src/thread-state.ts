export function mergeThread<T extends { publicId: string; createdAt: string }>(
  previous: T[],
  incoming: T[],
) {
  const messages = new Map(previous.map((item) => [item.publicId, item]));
  for (const item of incoming) messages.set(item.publicId, item);
  return [...messages.values()].sort(
    (a, b) =>
      Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.publicId.localeCompare(b.publicId),
  );
}
