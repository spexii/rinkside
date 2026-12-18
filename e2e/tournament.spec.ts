import { expect, test, type Page } from "@playwright/test";

/** One story: set the site up, run a small tournament from entries to closing, then check what a plain user may do. */
test.describe.configure({ mode: "serial" });

const ADMIN = { name: "Ada Admin", email: "ada@example.com", username: "ada", password: "correct horse battery" };
const PLAYERS = [["Alice", "Alpha"], ["Bob", "Beta"], ["Cleo", "Gamma"], ["Dan", "Delta"]];

async function signIn(page: Page, who: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="who"]').fill(who);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}

/** Plays every open game of the page: the home player wins 2-1. */
async function playOpenGames(page: Page, tournamentId: string) {
  await page.goto(`/tournaments/${tournamentId}/games`);
  const open = page.getByRole("button", { name: "Save result" });
  while ((await open.count()) > 0) {
    const before = await open.count();
    const row = page.locator("form").filter({ has: open.first() }).first();
    await row.locator('input[name="homeScore"]').fill("2");
    await row.locator('input[name="awayScore"]').fill("1");
    await row.getByText("Stats (optional)").click();
    await row.locator('input[name="homeShots"]').fill("30");
    await row.getByRole("button", { name: "Save result" }).click();
    await expect(open).toHaveCount(before - 1);
  }
}

let tournamentId = "";

test("a new site sends everybody to the setup, and the setup makes the first admin", async ({ page }) => {
  await page.goto("/tournaments");
  await expect(page).toHaveURL(/\/setup$/);
  await page.locator('input[name="siteName"]').fill("E2E League");
  await page.locator('input[name="name"]').fill(ADMIN.name);
  await page.locator('input[name="email"]').fill(ADMIN.email);
  await page.locator('input[name="username"]').fill(ADMIN.username);
  await page.locator('input[name="password"]').fill(ADMIN.password);
  await page.locator('input[name="again"]').fill(ADMIN.password);
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/login$/);

  // The setup is closed now
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/login$/);
});

test("signing in works by username and by email, and a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="who"]').fill(ADMIN.username);
  await page.locator('input[name="password"]').fill("wrong password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Wrong username or password");

  await signIn(page, ADMIN.email, ADMIN.password);
  await signOut(page);
  await signIn(page, ADMIN.username, ADMIN.password);
  await expect(page.getByRole("link", { name: "E2E League" })).toBeVisible();
});

test("an admin adds players and a team", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  for (const [first, last] of PLAYERS) {
    await page.goto("/players/new");
    await page.getByLabel("First name").fill(first);
    await page.getByLabel("Last name").fill(last);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: `${first} ${last}` })).toBeVisible();
  }
  await page.goto("/teams/new");
  await page.getByLabel("City").fill("Boston");
  await page.getByLabel("Name", { exact: true }).fill("Bruins");
  await page.getByLabel("Initials").fill("bos");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Boston Bruins")).toBeVisible();

  await page.goto("/players");
  for (const [first, last] of PLAYERS) await expect(page.getByRole("link", { name: `${first} ${last}` })).toBeVisible();
});

test("a moderator makes a tournament, adds the entries and makes the schedule", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/tournaments/new");
  await page.getByLabel("Name", { exact: true }).fill("Opening Cup");
  await page.getByLabel("Place").fill("The garage");
  await page.getByLabel("Game", { exact: true }).fill("NHL 26");
  await page.getByLabel("Start date").fill("2026-03-14");
  await page.locator('select[name="format"]').selectOption("single_division");
  await page.getByLabel("Advancing from each division").fill("4");
  await page.locator('select[name="semifinals"]').selectOption("1");
  await page.locator('select[name="bronzeGame"]').selectOption("1");
  await page.locator('select[name="final"]').selectOption("1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Opening Cup" })).toBeVisible();
  tournamentId = new URL(page.url()).pathname.split("/").pop()!;

  await page.goto(`/tournaments/${tournamentId}/entries`);
  for (let i = 0; i < PLAYERS.length; i++) {
    await page.locator('select[name="playerId"]').first().selectOption({ index: 0 });
    await page.locator('select[name="division"]').first().selectOption("1");
    await page.locator('select[name="teamId"]').first().selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(i === 0 ? "1 entry" : `${i + 1} entries`)).toBeVisible();
  }

  await page.getByRole("button", { name: "Draw the pick order" }).click();
  await expect(page.locator("p[role=status]")).toContainText("pick order was drawn for 4 players");
  await page.getByRole("button", { name: "Make the schedule" }).click();
  await expect(page.locator("p[role=status]")).toContainText("6 games made");
});

test("the games are played, the playoffs are made and the tournament is closed", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);

  // Not ready before the games are played
  await page.goto(`/tournaments/${tournamentId}/close`);
  await page.getByRole("button", { name: "Make the next playoff round" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("still to be played");

  await playOpenGames(page, tournamentId);
  await page.goto(`/tournaments/${tournamentId}/close`);
  await page.getByRole("button", { name: "Make the next playoff round" }).click();
  await expect(page.locator("p[role=status]")).toContainText("2 playoff games made");

  await playOpenGames(page, tournamentId);
  await page.goto(`/tournaments/${tournamentId}/close`);
  await page.getByRole("button", { name: "Make the next playoff round" }).click();
  await expect(page.locator("p[role=status]")).toContainText("2 playoff games made");

  // The bronze game cannot be played: it stays for history with the reason, and the places 3 and 4 are decided by the rules
  await page.goto(`/tournaments/${tournamentId}/games`);
  await page.getByLabel("Reason it cannot be played").fill("One of the players had to leave");
  await page.getByRole("button", { name: "Not played" }).click();
  await expect(page.getByText("Not played: One of the players had to leave")).toBeVisible();

  await playOpenGames(page, tournamentId);
  await page.goto(`/tournaments/${tournamentId}/close`);
  await expect(page.getByText("Final standings if closed now")).toBeVisible();
  await expect(page.getByText("Bronze game not played").first()).toBeVisible();
  await expect(page.getByText("game not played: One of the players had to leave").first()).toBeVisible();
  await page.getByRole("button", { name: "Close the tournament" }).click();
  await expect(page.locator("p[role=status]")).toContainText("The tournament is closed");

  await page.goto(`/tournaments/${tournamentId}`);
  await expect(page.getByRole("heading", { name: "Final standings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Semifinals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Games not played" })).toBeVisible();
  // The bracket page draws the rounds with the entries and the final
  await page.getByRole("link", { name: "Bracket" }).click();
  await expect(page.getByRole("heading", { name: "Playoff bracket" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Semifinals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final", exact: true })).toBeVisible();
  await expect(page.getByText("Alice A.").first()).toBeVisible();
  await page.goto("/trophies");
  await expect(page.getByText("Opening Cup").first()).toBeVisible();
  await page.goto("/ranking");
  await expect(page.locator("main")).not.toContainText("No ranking");

  // The stats typed into the game form were saved
  const games = await (await page.request.get(`/api/v1/tournaments/${tournamentId}/games`)).json();
  expect(games.data.length).toBeGreaterThan(0);
  for (const game of games.data.filter((g: { voided: boolean }) => !g.voided)) expect(game.homeStats.shots).toBe(30);
});

test("an admin makes a user, who can read but not change anything", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/admin/users");
  await page.getByLabel("Name", { exact: true }).fill("Una User");
  await page.getByLabel("Email").fill("una@example.com");
  await page.getByLabel("Username", { exact: true }).fill("una");
  await page.getByLabel("Password (8 or more)").fill("una-password-1");
  await page.getByRole("button", { name: "Make the account" }).click();
  await expect(page.locator("p[role=status]")).toContainText("The account was made");
  await signOut(page);

  // Nobody signed in: the pages ask for a sign-in
  await page.goto("/tournaments");
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, "una", "una-password-1");
  await page.goto(`/tournaments/${tournamentId}`);
  await expect(page.getByRole("heading", { name: "Opening Cup" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Entries" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);

  for (const path of ["/players/new", "/tournaments/new", `/tournaments/${tournamentId}/games`, "/admin/users", "/admin/settings"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
});

test("an admin writes the about text, and the page shows it above the rules of the settings", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "About and rules" })).toBeVisible();
  await expect(page.getByText("3 for a win in regulation time")).toBeVisible();

  await page.goto("/admin/settings");
  await page.getByLabel("Text in English").fill("We play for the cup.\n\nBring your own controller.");
  await page.getByLabel("Compensation points for a missed tournament").fill("250");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved");

  await page.goto("/about");
  await expect(page.getByText("We play for the cup.")).toBeVisible();
  await expect(page.getByText("Bring your own controller.")).toBeVisible();
  await expect(page.getByText("gets 250 points for it")).toBeVisible();
  await signOut(page);
});

test("a token lets another app use the API as its user, and only as long as it exists", async ({ page, request }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/tokens");
  await page.getByLabel("What it is for").fill("Score keeper");
  await page.getByRole("button", { name: "Make the token" }).click();
  const token = (await page.getByTestId("new-token").textContent())!.trim();
  expect(token).toMatch(/^rk_/);
  await expect(page.getByText("Score keeper")).toBeVisible();
  const auth = { Authorization: `Bearer ${token}` };

  // No cookies here: the token alone is who the request is
  const list = await request.get("/api/v1/tournaments", { headers: auth });
  expect(list.status()).toBe(200);
  const tournament = (await list.json()).data[0];
  const games = (await (await request.get(`/api/v1/tournaments/${tournament.id}/games`, { headers: auth })).json()).data;
  expect(games.length).toBeGreaterThan(0);

  // The admin may write, so the body and the state of the tournament are what is checked
  const bad = await request.post(`/api/v1/tournaments/${tournament.id}/games`, { headers: auth, data: { gameType: "nope", homePlayerId: 1, awayPlayerId: 2 } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error.key).toBe("fieldChoice");
  const closed = await request.put(`/api/v1/games/${games[0].id}`, { headers: auth, data: { homeScore: 2, awayScore: 1, winType: "regulation", closed: true } });
  expect(closed.status()).toBe(409);

  // The admin side over the API: a player, a tournament, an entry, a change, and clean-up
  const player = await request.post("/api/v1/players", { headers: auth, data: { firstName: "Api", lastName: "Player" } });
  expect(player.status()).toBe(201);
  const playerId = (await player.json()).data.id;
  expect((await request.post("/api/v1/players", { headers: auth, data: { firstName: "Api" } })).status()).toBe(400);
  const made = await request.post("/api/v1/tournaments", {
    headers: auth,
    data: { name: "Api Cup", place: "Cloud", console: "PS5", game: "NHL", startDate: "2026-05-01", format: "single_division", qualifyingAmount: 4, bestOf: { semifinals: 3, bronzeGame: null, final: 3 } },
  });
  expect(made.status()).toBe(201);
  const madeId = (await made.json()).data.id;
  const entered = await request.post(`/api/v1/tournaments/${madeId}/entries`, { headers: auth, data: { playerId, division: 1 } });
  expect(entered.status()).toBe(201);
  expect((await request.post(`/api/v1/tournaments/${madeId}/entries`, { headers: auth, data: { playerId } })).status()).toBe(400);
  expect((await request.put(`/api/v1/tournaments/${madeId}/entries/${playerId}`, { headers: auth, data: { disqualified: true } })).status()).toBe(200);
  const shown = (await (await request.get(`/api/v1/tournaments/${madeId}`, { headers: auth })).json()).data;
  expect(shown.tournament).toMatchObject({ name: "Api Cup", semifinalsBestOf: 3, bronzeGameBestOf: null });
  expect(shown.entries[0]).toMatchObject({ playerId, disqualified: true });
  expect((await request.put(`/api/v1/tournaments/${madeId}`, { headers: auth, data: { name: "Api Cup 2", place: "Cloud", console: "PS5", game: "NHL", startDate: "2026-05-01" } })).status()).toBe(200);
  expect((await request.delete(`/api/v1/tournaments/${madeId}/entries/${playerId}`, { headers: auth })).status()).toBe(200);
  expect((await request.delete(`/api/v1/tournaments/${madeId}`, { headers: auth })).status()).toBe(200);
  expect((await request.delete(`/api/v1/players/${playerId}`, { headers: auth })).status()).toBe(200);
  expect((await request.get(`/api/v1/tournaments/${madeId}`, { headers: auth })).status()).toBe(404);

  // A wrong token is nobody, even where the session of the page would work
  expect((await request.get("/api/v1/tournaments", { headers: { Authorization: `Bearer ${token}x` } })).status()).toBe(401);

  // Revoking stops it at once
  await page.getByRole("button", { name: "Revoke Score keeper" }).click();
  await expect(page.getByText("You have no tokens.")).toBeVisible();
  expect((await request.get("/api/v1/tournaments", { headers: auth })).status()).toBe(401);
  await signOut(page);
});

// A 2x2 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGMwTpsJRAwQCgAf7gTJ/qZDUgAAAABJRU5ErkJggg==", "base64");

test("a moderator adds an image and a video, they show on the tournament page, and can be deleted", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto(`/tournaments/${tournamentId}/media`);
  await expect(page.getByText("Nothing yet.")).toBeVisible();

  // Something that is not an image is refused
  await page.locator("input[name=image]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText("JPEG or a PNG");

  await page.locator("input[name=image]").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
  await page.locator("select[name=category]").selectOption("pose");
  await page.locator("input[name=caption]").first().fill("Group photo");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator("p[role=status]")).toContainText("Added");
  await expect(page.getByRole("button", { name: "Save caption" })).toHaveCount(1);

  await page.locator("input[name=image]").setInputFiles([]);
  await page.locator("input[name=video]").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save caption" })).toHaveCount(2);

  // The gallery shows both, and the files are served
  await page.goto(`/tournaments/${tournamentId}`);
  await expect(page.getByRole("heading", { name: "Images and videos" })).toBeVisible();
  await expect(page.getByAltText("Group photo")).toBeVisible();
  await expect(page.locator("iframe[src*='youtube-nocookie.com/embed/dQw4w9WgXcQ']")).toHaveCount(1);
  const { data } = await (await page.request.get(`/api/v1/tournaments/${tournamentId}/media`)).json();
  const image = data.find((m: { kind: string }) => m.kind === "image");
  const file = await page.request.get(image.fileUrl);
  expect(file.headers()["content-type"]).toBe("image/png");
  expect((await page.request.get(image.thumbnailUrl)).headers()["content-type"]).toBe("image/jpeg");

  // Nobody signed in gets nothing, not even the file
  await signOut(page);
  expect((await page.request.get(image.fileUrl)).status()).toBe(401);

  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto(`/tournaments/${tournamentId}/media`);
  page.on("dialog", (dialog) => dialog.accept());
  while ((await page.getByRole("button", { name: "Delete" }).count()) > 0) {
    const before = await page.getByRole("button", { name: "Delete" }).count();
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(before - 1);
  }
  await expect(page.getByText("Nothing yet.")).toBeVisible();
  expect((await page.request.get(image.fileUrl)).status()).toBe(404);
});

test("a moderator is told when the site has no photo reader", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const response = await page.request.post("/api/v1/stats-photo", { multipart: { image: { name: "x.png", mimeType: "image/png", buffer: png } } });
  expect(response.status()).toBe(501);
  await page.goto(`/tournaments/${tournamentId}/games`);
  await expect(page.getByRole("button", { name: "Read from a photo" })).toHaveCount(0);
});

test("the API answers a signed-in user, and refuses somebody who is not", async ({ page, request }) => {
  // Without a session
  const refused = await request.get("/api/v1/tournaments");
  expect(refused.status()).toBe(401);
  expect(await refused.json()).toEqual({ error: { code: "unauthorized", message: "Sign in first." } });
  expect((await request.get("/api/v1/health")).status()).toBe(200);
  expect((await (await request.get("/api/v1/openapi.json")).json()).openapi).toBe("3.1.0");

  // With the session cookie of the page
  await signIn(page, "una", "una-password-1");
  const list = await page.request.get("/api/v1/tournaments");
  expect(list.status()).toBe(200);
  const { data } = await list.json();
  expect(data).toHaveLength(1);
  expect(data[0].name).toBe("Opening Cup");

  expect((await page.request.get(`/api/v1/tournaments/${data[0].id}`)).status()).toBe(200);
  expect((await page.request.get("/api/v1/tournaments/999999")).status()).toBe(404);
  expect((await page.request.get("/api/v1/tournaments/abc")).status()).toBe(404);
  expect((await page.request.get("/api/v1/stats?phase=nope")).status()).toBe(400);
  expect((await page.request.get("/api/v1/players")).status()).toBe(200);
  expect((await page.request.post(`/api/v1/tournaments/${data[0].id}/media`, { multipart: { video: "dQw4w9WgXcQ" } })).status()).toBe(403);

  // Reading a photo is for moderators
  const photo = await page.request.post("/api/v1/stats-photo", { multipart: { image: { name: "x.png", mimeType: "image/png", buffer: Buffer.from("x") } } });
  expect(photo.status()).toBe(403);
});

test("the language of the site is a setting: Finnish shows Finnish words and dates, and it can be switched back", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/tournaments");
  await expect(page.getByRole("link", { name: "Tournaments", exact: true })).toBeVisible();
  await expect(page.getByText("Mar 14, 2026")).toBeVisible();

  await page.goto("/admin/settings");
  await page.locator("select[name=language]").selectOption("fi");
  await page.getByRole("button", { name: "Save" }).click();
  // The message is in the new language already
  await expect(page.locator("p[role=status]")).toContainText("Tallennettu");

  await page.goto("/tournaments");
  await expect(page.getByRole("link", { name: "Turnaukset", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Turnaukset" })).toBeVisible();
  await expect(page.getByText("14.3.2026")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fi");
  await page.goto(`/tournaments/${tournamentId}`);
  await expect(page.getByRole("heading", { name: "Lopputulokset" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pudotuspelit", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Välierät" })).toBeVisible();

  // A refused form says why in Finnish too
  await page.goto("/tournaments/new");
  await page.getByLabel("Nimi", { exact: true }).fill("Bad Cup");
  await page.getByLabel("Paikka").fill("Home");
  await page.getByLabel("Peli", { exact: true }).fill("NHL");
  await page.getByLabel("Alkamispäivä").fill("2026-06-10");
  await page.getByLabel("Päättymispäivä").fill("2026-06-01");
  await page.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Turnaus ei voi päättyä ennen alkamistaan.");
  expect((await (await page.request.get("/api/v1/tournaments/999999")).json()).error.message).toBe("Ei löytynyt.");

  // Back to English
  await page.goto("/admin/settings");
  await page.locator("select[name=language]").selectOption("en");
  await page.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved");
  await page.goto("/tournaments");
  await expect(page.getByRole("heading", { name: "Tournaments" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a round can be left as not played: the bronze game of a tournament", async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password);
  await page.goto("/tournaments/new");
  await page.getByLabel("Name", { exact: true }).fill("No Bronze Cup");
  await page.getByLabel("Place").fill("The garage");
  await page.getByLabel("Game", { exact: true }).fill("NHL 26");
  await page.getByLabel("Start date").fill("2026-04-18");
  await page.locator('select[name="semifinals"]').selectOption("1");
  await page.locator('select[name="final"]').selectOption("1");
  // The bronze game stays on its first option
  await expect(page.locator('select[name="bronzeGame"]')).toHaveValue("");
  await expect(page.locator('select[name="bronzeGame"]').locator("option").first()).toHaveText("Not played");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "No Bronze Cup" })).toBeVisible();

  await page.goto(`${new URL(page.url()).pathname}/edit`);
  await expect(page.locator('select[name="bronzeGame"]')).toHaveValue("");
  await expect(page.locator('select[name="semifinals"]')).toHaveValue("1");
});
