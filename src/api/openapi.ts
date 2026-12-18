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
        "Tournaments, players, teams, stats and the ranking, and the games of a tournament. Another app sends an API token (made on the " +
        "site, at /tokens) as `Authorization: Bearer <token>` and acts as the user of the token; a browser uses the session cookie. " +
        "Who may read depends on the site setting `readAccess`. Every success is `{ data }`, every failure `{ error: { code, message } }`.",
    },
    servers: [{ url: "/api/v1" }],
    paths: {
      "/health": { get: { summary: "The app is running", security: [], responses: { "200": { description: "ok" } } } },
      "/tournaments": get("All tournaments", ok("Tournaments", true)),
      "/tournaments/{id}": byId("One tournament with its entries, table, games and playoffs", ok("The tournament")),
      "/tournaments/{id}/games": {
        get: { summary: "The games of a tournament", parameters: [id], responses: { "200": ok("Games", true), "404": { $ref: "#/components/responses/Error" }, ...errors } },
        post: {
          summary: "Add a game to an open tournament (moderators): a playoff game, or a regular season game of a manual tournament. Save its result afterwards.",
          parameters: [id],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["gameType", "homePlayerId", "awayPlayerId"],
                  properties: {
                    gameType: { enum: ["regular", "final", "bronze", "semifinal", "quarterfinal", "eighthfinal", "wildcard"] },
                    homePlayerId: { type: "integer" },
                    awayPlayerId: { type: "integer" },
                    division: { type: "integer", description: "For a regular season game" },
                  },
                },
              },
            },
          },
          responses: { "201": ok("The id of the new game"), "400": { $ref: "#/components/responses/Error" }, ...errors },
        },
      },
      "/games/{id}": {
        put: {
          summary: "Save the result of a game of an open tournament (moderators). `closed: false` saves it as still to be played.",
          parameters: [id],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["homeScore", "awayScore", "winType", "closed"],
                  properties: {
                    homeScore: { type: "integer", minimum: 0, maximum: 99 },
                    awayScore: { type: "integer", minimum: 0, maximum: 99 },
                    winType: { enum: ["regulation", "overtime", "shootout", "walkover"] },
                    closed: { type: "boolean" },
                    voided: { type: "boolean" },
                    playedOn: { type: ["string", "null"], description: "YYYY-MM-DD" },
                    additionalInfo: { type: ["string", "null"] },
                    home: { $ref: "#/components/schemas/SideStats" },
                    away: { $ref: "#/components/schemas/SideStats" },
                  },
                },
              },
            },
          },
          responses: { "200": ok("The id of the game"), "400": { $ref: "#/components/responses/Error" }, "404": { $ref: "#/components/responses/Error" }, "409": { $ref: "#/components/responses/Error" }, ...errors },
        },
        delete: { summary: "Delete a game that is not closed (moderators)", parameters: [id], responses: { "200": ok("Deleted"), "404": { $ref: "#/components/responses/Error" }, "409": { $ref: "#/components/responses/Error" }, ...errors } },
      },
      "/games/{id}/reopen": {
        post: { summary: "Open a closed game again so its result can be changed (moderators)", parameters: [id], responses: { "200": ok("The id of the game"), "404": { $ref: "#/components/responses/Error" }, "409": { $ref: "#/components/responses/Error" }, ...errors } },
      },
      "/games/{id}/void": {
        post: {
          summary: "Mark a bronze game without a result as not played, with the reason (moderators). It stays for history and closing does not wait for it.",
          parameters: [id],
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["reason"], properties: { reason: { type: "string", maxLength: 500 } } } } } },
          responses: { "200": ok("The id of the game"), "404": { $ref: "#/components/responses/Error" }, "409": { $ref: "#/components/responses/Error" }, ...errors },
        },
      },
      "/games/{id}/restore": {
        post: { summary: "Take the not-played mark off a game so it can be played after all (moderators)", parameters: [id], responses: { "200": ok("The id of the game"), "404": { $ref: "#/components/responses/Error" }, "409": { $ref: "#/components/responses/Error" }, ...errors } },
      },
      "/players": get("All players", ok("Players", true)),
      "/players/{id}": byId("One player with the results and records", ok("The player")),
      "/teams": get("All teams", ok("Teams", true)),
      "/stats": get("Player stats of all tournaments", ok("Stats rows", true), {
        parameters: [{ name: "phase", in: "query", schema: { enum: ["regular", "playoffs"], default: "regular" } }],
      }),
      "/trophies": get("The trophy table", ok("Trophies")),
      "/stats-photo": {
        post: {
          summary: "Read the stats screen of a photo (moderators; only when the site has a reader). Nothing is saved.",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: { type: "object", required: ["image"], properties: { image: { type: "string", format: "binary", description: "JPEG, PNG or WebP, up to 5 MB" } } },
              },
            },
          },
          responses: {
            "200": ok("The reading: both sides with team, score, shots, hits, faceoffsWon, penaltyMinutes, powerPlayGoals and powerPlays, null where unreadable; isStatsScreen, confidence and notes"),
            "400": { $ref: "#/components/responses/Error" },
            "501": { $ref: "#/components/responses/Error" },
            "502": { $ref: "#/components/responses/Error" },
            ...errors,
          },
        },
      },
      "/tournaments/{id}/media": {
        get: { summary: "The images and videos of a tournament", parameters: [id], responses: { "200": ok("Media", true), "404": { $ref: "#/components/responses/Error" }, ...errors } },
        post: {
          summary: "Add an image or a video (moderators). An image is checked by its content, cleaned of metadata and given a thumbnail.",
          parameters: [id],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  properties: {
                    image: { type: "string", format: "binary", description: "JPEG or PNG, up to 20 MB" },
                    video: { type: "string", description: "A YouTube or Vimeo link or id, or another https link (instead of image)" },
                    gameId: { type: "integer", description: "A game of this tournament" },
                    category: { enum: ["stats", "pose"] },
                    caption: { type: "string", maxLength: 300 },
                  },
                },
              },
            },
          },
          responses: { "201": ok("The new item"), "400": { $ref: "#/components/responses/Error" }, ...errors },
        },
      },
      "/media/{id}": {
        patch: {
          summary: "Change the caption or the category of an item, or move it up or down in the order (moderators)",
          parameters: [id],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { type: "object", properties: { caption: { type: ["string", "null"] }, category: { enum: ["stats", "pose", null] }, move: { enum: ["up", "down"] } } },
              },
            },
          },
          responses: { "200": ok("The item"), "400": { $ref: "#/components/responses/Error" }, "404": { $ref: "#/components/responses/Error" }, ...errors },
        },
        delete: { summary: "Delete an item and its files (moderators)", parameters: [id], responses: { "200": ok("Deleted"), "404": { $ref: "#/components/responses/Error" }, ...errors } },
      },
      "/media/{id}/file": {
        get: {
          summary: "The image",
          parameters: [id],
          responses: { "200": { description: "The image", content: { "image/jpeg": {}, "image/png": {} } }, "404": { $ref: "#/components/responses/Error" }, ...errors },
        },
      },
      "/media/{id}/thumbnail": {
        get: {
          summary: "The thumbnail of the image",
          parameters: [id],
          responses: { "200": { description: "A JPEG", content: { "image/jpeg": {} } }, "404": { $ref: "#/components/responses/Error" }, ...errors },
        },
      },
      "/ranking": get("The all-time ranking", ok("The ranking")),
    },
    security: [{ bearer: [] }, { cookie: [] }],
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: "An API token made at /tokens" },
        cookie: { type: "apiKey", in: "cookie", name: "better-auth.session_token", description: "The session of a signed in browser" },
      },
      schemas: {
        SideStats: {
          type: "object",
          properties: {
            shots: { type: "integer" },
            hits: { type: "integer" },
            faceoffsWon: { type: "integer" },
            penaltyMinutes: { type: "integer" },
            powerPlayGoals: { type: "integer" },
            powerPlays: { type: "integer" },
          },
        },
      },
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
                      code: { enum: ["unauthorized", "forbidden", "not_found", "invalid_input", "in_use", "not_configured", "reader_failed", "server_error"] },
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
