# Contributing

Thanks for helping. Rinkside is early, so the best way to start is to open an issue and say what you would like to do.

## Run it

See [Development](README.md#development) in the README. In short: `pnpm install`, `pnpm dev`, and before a pull
request `pnpm lint && pnpm typecheck && pnpm test`.

## Where things go

- The rules of the tournament (scoring, standings, formats, scheduling) are pure TypeScript in `src/domain`,
  with a test next to every file. They may not import the framework, the database or the other layers, and
  ESLint checks it. See [docs/architecture.md](docs/architecture.md).
- What the app should do is in [docs/spec](docs/spec/README.md). If you change a behaviour, change the spec too.

## License of contributions

By opening a pull request you agree that your contribution is licensed under the project's license
([AGPL-3.0](LICENSE)). You keep the copyright of your work, and there is no CLA.

Signed-off commits are not required for now. If the project grows and provenance becomes important, we may
check later whether to adopt the [Developer Certificate of Origin](https://developercertificate.org/)
(`git commit -s`).

## Pull requests

- Keep them small and focused.
- Add or update tests, especially for anything in `src/domain`.
- AI-assisted code is welcome (the project itself is developed that way), but you are responsible for what you submit:
  read it, run it, and understand it.
