import { onRequestGet } from "./functions/api/geo.js";

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/geo" && request.method === "GET") {
      return onRequestGet({ request });
    }
    return env.ASSETS.fetch(request);
  }
};
