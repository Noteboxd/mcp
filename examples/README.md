# Examples

Runnable snippets for Noteboxd API v2. Verify your account, accept v2 terms and create a key at
[developers.noteboxd.com](https://developers.noteboxd.com):

```bash
export NOTEBOXD_API_KEY=nb_live_your_key
```

| File | Shows |
| --- | --- |
| [`curl.sh`](./curl.sh) | Raw REST calls |
| [`typescript/recommend-agent.ts`](./typescript/recommend-agent.ts) | A small "what to try next" recommender (paid-only similarity; opt in) |
| [`python/quickstart.py`](./python/quickstart.py) | Search and fetch a profile in Python |

The MCP server itself needs no code. Point your client at `@noteboxd/mcp` (see the [root README](../README.md)).

The examples make real API requests when run. Check your plan and usage before running; set `NOTEBOXD_RUN_PAID_EXAMPLES=1` only when you want the paid trending or similarity examples. The package test suite uses fake responses only.
