import { json } from "./authenticated.ts";

export async function placesRequest(
  request: Request,
  parameter: "input" | "placeId",
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const body = await request.json().catch(() => null);
  const value = body?.[parameter];
  if (typeof value !== "string" || !value.trim()) {
    return json({ error: `${parameter} is required` }, 400);
  }

  const key = Deno.env.get("GOOGLE_PLACES_API_KEY");
  if (!key) return json({ error: "Places service is not configured" }, 503);

  const autocomplete = parameter === "input";
  const operation = autocomplete ? "autocomplete" : "details";
  const url = new URL(`https://maps.googleapis.com/maps/api/place/${operation}/json`);
  url.searchParams.set(autocomplete ? "input" : "place_id", value.trim());
  url.searchParams.set("key", key);
  if (!autocomplete) url.searchParams.set("fields", "name,formatted_address");

  let response: Response;
  try {
    response = await fetcher(url, { signal: AbortSignal.timeout(10000) });
  } catch {
    return json({ error: "Places service unavailable" }, 502);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) return json({ error: "Places service unavailable" }, 502);
  if (autocomplete && data.status === "ZERO_RESULTS") return json([]);
  if (data.status !== "OK") {
    const status = data.status === "INVALID_REQUEST" || data.status === "NOT_FOUND" ? 400 : 502;
    // Provider error messages may include configuration details. Return only the status.
    const message = typeof data.status === "string" && /^[A-Z_]+$/.test(data.status) ? data.status : "UNKNOWN_ERROR";
    return json({ error: `Places request failed: ${message}` }, status);
  }

  return json(autocomplete ? data.predictions ?? [] : data.result ?? {});
}
