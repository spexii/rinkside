/**
 * The OpenAPI description of `/api/v1`. Every route under `src/app/api/v1` must be here: a test compares them.
 * The shapes of `data` are those of the service results (see `src/services`); they are described loosely for now.
 */
export function openApiDocument(siteName: string) {
  const id = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } } as const;
  const ok = (description: string, many = false) => ({
    description,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["data"],
          properties: { data: many ? { type: "array", items: { type: "object" } } : { type: "object" } },
        },
      },
    },
  });
  const errors = {
    "401": { $ref: "#/components/responses/Error" },
    "403": { $ref: "#/components/responses/Error" },
  };
  const get = (summary: string, response: ReturnType<typeof ok>, extra: object = {}) => ({
    get: { summary, ...extra, responses: { "200": response, ...errors } },
  });
  const byId = (summary: string, response: ReturnType<typeof ok>) => ({
    get: { summary, parameters: [id], responses: { "200": response, "404": { $ref: "#/components/responses/Error" }, ...errors } },
  });

  return {
    openapi: "3.1.0",
    info: {
      title: `${siteName} API`,
      version: "1",
      description:
        "Read access to tournaments, players, teams, stats and the ranking. Sign in on the site first: the session cookie is used. " +
        "Who may read depends on the site setting `readAccess`. Every success is `{ data }`, every failure `{ error: { code, message } }`.",
    },
    servers: [{ url: "/api/v1" }],
    paths: {
      "/health": { get: { summary: "The app is running", security: [], responses: { "200": { description: "ok" } } } },
      "/tournaments": get("All tournaments", ok("Tournaments", true)),
      "/tournaments/{id}": byId("One tournament with its entries, table, games and playoffs", ok("The tournament")),
      "/tournaments/{id}/games": byId("The games of a tournament", ok("Games", true)),
      "/players": get("All players", ok("Players", true)),
      "/players/{id}": byId("One player with the results and records", ok("The player")),
      "/teams": get("All teams", ok("Teams", true)),
      "/stats": get("Player stats of all tournaments", ok("Stats rows", true), {
        parameters: [{ name: "phase", in: "query", schema: { enum: ["regular", "playoffs"], default: "regular" } }],
      }),
      "/trophies": get("The trophy table", ok("Trophies")),
      "/ranking": get("The all-time ranking", ok("The ranking")),
    },
    components: {
      responses: {
        Error: {
          description: "An error",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["error"],
                properties: {
                  error: {
                    type: "object",
                    required: ["code", "message"],
                    properties: {
                      code: { enum: ["unauthorized", "forbidden", "not_found", "invalid_input", "in_use", "server_error"] },
                      message: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}
