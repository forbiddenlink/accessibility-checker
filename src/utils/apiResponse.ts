/**
 * Read a JSON API response without assuming the body is JSON. Proxies and
 * platform error pages return HTML on 5xx, which would otherwise surface as
 * a confusing JSON parse error.
 */
export async function parseApiBody(
  response: Response,
): Promise<Record<string, any> | null> {
  try {
    const data = await response.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

/** Server-provided error message when present, otherwise a generic one. */
export function apiErrorMessage(
  response: Response,
  data: Record<string, any> | null,
): string {
  const message = data?.error;
  return typeof message === "string" && message
    ? message
    : `Analysis failed (HTTP ${response.status})`;
}

/** Parse the body and throw an Error with a usable message when not ok. */
export async function readApiJson(
  response: Response,
): Promise<Record<string, any>> {
  const data = await parseApiBody(response);
  if (!response.ok) throw new Error(apiErrorMessage(response, data));
  if (!data) throw new Error("Analysis returned an unreadable response");
  return data;
}
