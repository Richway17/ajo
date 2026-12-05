import { ACTION_HEADERS } from "@/lib/actions";

export const GET = () =>
  new Response(JSON.stringify({
    rules: [
      { pathPattern: "/pay/*", apiPath: "/api/actions/pay/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  }), { headers: ACTION_HEADERS });
export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });
