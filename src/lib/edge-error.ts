export async function edgeErrorMessage(error: unknown, fallback: string): Promise<string> {
  const failure = error as { context?: Response; message?: string } | null;
  if (failure?.context instanceof Response) {
    try {
      const body = await failure.context.clone().json();
      if (typeof body.error === 'string') return body.error;
    } catch { /* Preserve the ordinary error when there is no JSON response. */ }
  }
  return failure?.message ?? fallback;
}