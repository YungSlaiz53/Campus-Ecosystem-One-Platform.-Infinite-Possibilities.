#!/usr/bin/env node
import 'dotenv/config';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CampusStore } from '../../server/store';
import { createCampusMcpServer } from './server';

async function main() {
  const store = new CampusStore();
  const mcpServer = createCampusMcpServer(store);
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);
  console.error('[Campus MCP] Read-only Campus Ecosystem MCP server running on stdio transport.');
}

main().catch((err) => {
  console.error('[Campus MCP] Fatal startup error:', err);
  process.exit(1);
});
