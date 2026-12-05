/*
 * Cloudflare Pages Function: GET /api/geo
 * Returns only the ISO country code inferred by Cloudflare.
 * This project does not store or log the visitor's raw IP address.
 */
export function onRequestGet({ request }) {
  const country = request.cf && request.cf.country
    ? String(request.cf.country).toUpperCase()
    : "XX";

  return new Response(JSON.stringify({ country }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
