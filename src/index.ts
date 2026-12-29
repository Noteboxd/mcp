#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { NoteboxdClient } from "./client.js";
import { registerTools } from "./tools.js";
import {
  PACKAGE_NAME,
  PACKAGE_VERSION,
  DEFAULT_API_BASE_URL,
  DEVELOPER_PORTAL_URL,
} from "./config.js";

function resolveApiKey(): string | undefined {
  const argv = process.argv.slice(2);
  const flagIdx = argv.indexOf("--api-key");
  if (flagIdx !== -1 && argv[flagIdx + 1]) return argv[flagIdx + 1];
  const inline = argv.find((a) => a.startsWith("--api-key="));
  if (inline) return inline.slice("--api-key=".length);
  return process.env.NOTEBOXD_API_KEY;
}

async function main(): Promise<void> {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    process.stderr.write(
      `${PACKAGE_NAME}: no API key provided.\n` +
        `Set NOTEBOXD_API_KEY or pass --api-key <key>.\n` +
        `Verify your account, accept API v2 terms, and create a free key at ${DEVELOPER_PORTAL_URL}\n`,
    );
    process.exit(1);
  }

  const baseUrl = process.env.NOTEBOXD_API_BASE_URL || DEFAULT_API_BASE_URL;
  const client = new NoteboxdClient({ apiKey, baseUrl });

  const server = new McpServer(
    { name: PACKAGE_NAME, version: PACKAGE_VERSION },
    { capabilities: { tools: {} } },
  );
  registerTools(server, client);

  await server.connect(new StdioServerTransport());

  // stdout carries the MCP protocol, so log to stderr.
  process.stderr.write(`${PACKAGE_NAME} v${PACKAGE_VERSION} ready (${baseUrl})\n`);
}

main().catch((err) => {
  process.stderr.write(`${PACKAGE_NAME}: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
