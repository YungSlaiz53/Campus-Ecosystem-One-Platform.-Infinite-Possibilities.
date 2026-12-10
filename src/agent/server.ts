import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CampusStore } from '../../server/store';
import {
  searchKnowledgeInputSchema,
  runSearchKnowledgeTool,
} from './tools/searchKnowledge';
import {
  academicInfoInputSchema,
  runAcademicInformationTool,
} from './tools/academicInformation';
import {
  generateQuizInputSchema,
  runGenerateQuizTool,
} from './tools/generateQuiz';
import {
  summarizeMaterialInputSchema,
  runSummarizeMaterialTool,
} from './tools/summarizeDocument';
import {
  findFacilityInputSchema,
  runFindCampusFacilityTool,
} from './tools/findCampusFacility';

export interface AgentToolDescriptor {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  privacyScope: 'public-campus-knowledge-only';
}

export const AGENT_TOOL_DESCRIPTORS: AgentToolDescriptor[] = [
  {
    name: 'search_campus_knowledge',
    title: 'Search Campus Knowledge Base',
    description: 'Searches institutional handbooks, calendars, regulations, and academic documents using grounded retrieval with page and source citations.',
    readOnly: true,
    privacyScope: 'public-campus-knowledge-only',
  },
  {
    name: 'get_academic_information',
    title: 'Get Academic Information',
    description: 'Retrieves university faculties, departments, courses, calendar summary, and upcoming campus events without accessing private student data.',
    readOnly: true,
    privacyScope: 'public-campus-knowledge-only',
  },
  {
    name: 'generate_practice_quiz',
    title: 'Generate Practice Quiz',
    description: 'Generates grounded practice multiple-choice questions and difficulty ratings from provided lecture text using local-only inference.',
    readOnly: true,
    privacyScope: 'public-campus-knowledge-only',
  },
  {
    name: 'summarize_lecture_material',
    title: 'Summarize Lecture Material',
    description: 'Produces a concise study summary and key concept list from cleaned lecture text.',
    readOnly: true,
    privacyScope: 'public-campus-knowledge-only',
  },
  {
    name: 'find_campus_facility',
    title: 'Find Campus Facility',
    description: 'Locates campus buildings, hostels, lecture theaters, libraries, and clinics with opening hours and coordinate precision metadata.',
    readOnly: true,
    privacyScope: 'public-campus-knowledge-only',
  },
];

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export function createCampusMcpServer(store: CampusStore): McpServer {
  const server = new McpServer({
    name: 'campus-ecosystem-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'search_campus_knowledge',
    {
      title: 'Search Campus Knowledge Base',
      description: AGENT_TOOL_DESCRIPTORS[0].description,
      inputSchema: searchKnowledgeInputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = runSearchKnowledgeTool(store, args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'get_academic_information',
    {
      title: 'Get Academic Information',
      description: AGENT_TOOL_DESCRIPTORS[1].description,
      inputSchema: academicInfoInputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = runAcademicInformationTool(store, args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'generate_practice_quiz',
    {
      title: 'Generate Practice Quiz',
      description: AGENT_TOOL_DESCRIPTORS[2].description,
      inputSchema: generateQuizInputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = await runGenerateQuizTool(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'summarize_lecture_material',
    {
      title: 'Summarize Lecture Material',
      description: AGENT_TOOL_DESCRIPTORS[3].description,
      inputSchema: summarizeMaterialInputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = await runSummarizeMaterialTool(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'find_campus_facility',
    {
      title: 'Find Campus Facility',
      description: AGENT_TOOL_DESCRIPTORS[4].description,
      inputSchema: findFacilityInputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = runFindCampusFacilityTool(store, args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  return server;
}

export async function executeAgentTool(
  store: CampusStore,
  toolName: string,
  rawArgs: unknown
): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  const argsObj = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  switch (toolName) {
    case 'search_campus_knowledge': {
      const parsed = searchKnowledgeInputSchema.safeParse(argsObj);
      if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid input' };
      return { ok: true, status: 200, data: runSearchKnowledgeTool(store, parsed.data) };
    }
    case 'get_academic_information': {
      const parsed = academicInfoInputSchema.safeParse(argsObj);
      if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid input' };
      return { ok: true, status: 200, data: runAcademicInformationTool(store, parsed.data) };
    }
    case 'generate_practice_quiz': {
      const parsed = generateQuizInputSchema.safeParse(argsObj);
      if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid input' };
      return { ok: true, status: 200, data: await runGenerateQuizTool(parsed.data) };
    }
    case 'summarize_lecture_material': {
      const parsed = summarizeMaterialInputSchema.safeParse(argsObj);
      if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid input' };
      return { ok: true, status: 200, data: await runSummarizeMaterialTool(parsed.data) };
    }
    case 'find_campus_facility': {
      const parsed = findFacilityInputSchema.safeParse(argsObj);
      if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid input' };
      return { ok: true, status: 200, data: runFindCampusFacilityTool(store, parsed.data) };
    }
    default:
      return {
        ok: false,
        status: 404,
        error: `Tool "${toolName}" is not registered or is blocked by read-only permission boundaries.`,
      };
  }
}
