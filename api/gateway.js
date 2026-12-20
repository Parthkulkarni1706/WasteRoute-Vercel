// Single Vercel Node function for all role-specific API requests.
let loading;
export default async function handler(req, res) {
  const input = new URL(req.url, "https://local.invalid");
  const route = input.searchParams.get("route");
  if (
    !/^\/(?:healthz|api\/[a-zA-Z0-9./_-]+)$/.test(route || "") ||
    route.includes("..")
  ) {
    res.statusCode = 404;
    return res.end("Unknown endpoint");
  }
  input.searchParams.delete("route");
  req.url = route + input.search;
  res.setHeader("Cache-Control", "private, no-store");
  try {
    loading ??= import("../server.js");
    const { default: app } = await loading;
    return app(req, res);
  } catch (err) {
    console.error("WasteRoute configuration error", err.name);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error:
          "Server setup incomplete. Check Vercel production variables and the production URL.",
      }),
    );
  }
}
