# Contributing

This is a thin MCP client over the public [Noteboxd API](https://developers.noteboxd.com).

## Development

```bash
pnpm install --ignore-workspace
cp .env.example .env            # add your NOTEBOXD_API_KEY
node --env-file=.env --import tsx src/index.ts   # or: NOTEBOXD_API_KEY=... pnpm dev
pnpm build
pnpm typecheck
```

To test against a client, point it at `node dist/index.js` with `NOTEBOXD_API_KEY` set.

## Scope

This package only wraps public `api.noteboxd.com/v1` endpoints. Please keep it that way:

- No internal routes, service tokens, or scraping.
- Each tool maps to one public endpoint. If the API adds an endpoint, add a matching tool in `src/tools.ts`.
- Tools stay read-only.

## Releasing

1. Bump the version in `package.json`, `src/config.ts`, and `server.json`.
2. `pnpm build`
3. `npm publish`
4. Update `server.json` in the MCP registry. Before submitting, add back the `$schema` field
   (`https://static.modelcontextprotocol.io/schemas/2025-07-09/server.schema.json`).

## Issues

Include the tool name, the arguments, and the response you got. Do not paste your real API key.
