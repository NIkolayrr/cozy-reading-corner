export async function withTimeout<T>(load: (signal: AbortSignal) => Promise<T>, controller: AbortController, timeoutMs = 10000): Promise<T> {
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await load(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}
