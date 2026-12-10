export type AiEngineState =
  | 'Connected and model loaded'
  | 'Connected but no model installed'
  | 'Model downloading or loading'
  | 'Model unavailable'
  | 'Inference failed'
  | 'Offline mode'
  | 'Cloud provider connected'
  | 'Simulated demonstration mode';

export type AiProviderKind = 'local_python' | 'ollama' | 'gemini' | 'offline';

export type RetrievalMethod = 'ollama-embeddings' | 'lexical-bm25' | 'none';

export interface CitationReference {
  documentId: string;
  chunkId?: string;
  title: string;
  source: string;
  institution?: string;
  academicSession?: string;
  reviewStatus?: 'Verified' | 'Needs Review' | 'Outdated';
  pageNumber?: number;
  section?: string;
  excerpt: string;
  updatedAt: string;
  score: number;
}

export interface DocumentPageInput {
  pageNumber: number;
  text: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  universityId: string;
  title: string;
  source: string;
  institution?: string;
  academicSession?: string;
  reviewStatus?: 'Verified' | 'Needs Review' | 'Outdated';
  updatedAt: string;
  chunkIndex: number;
  pageNumber?: number;
  section?: string;
  content: string;
  tokenCount: number;
  fingerprint: string;
  embedding?: number[];
}

export interface RetrievalResult {
  query: string;
  chunks: DocumentChunk[];
  citations: CitationReference[];
  hasCoverage: boolean;
  outdatedDocuments: string[];
  retrievalMethod: RetrievalMethod;
  nonCoverageMessage?: string;
}

export interface AiHealthReport {
  online: boolean;
  localOnline: boolean;
  externalAvailable: boolean;
  localOnlyEnforced: boolean;
  status: AiEngineState;
  provider: string;
  activeModel: string | null;
  models: Array<{ name: string; engine: string; sizeBytes?: number; modifiedAt?: string }>;
  localPython: {
    reachable: boolean;
    modelLoaded: boolean;
    modelLoading?: boolean;
    modelName: string | null;
    inferenceMode?: string;
    error?: string;
  };
  ollama: {
    reachable: boolean;
    url: string;
    models: string[];
    error?: string;
  };
  gemini: {
    configured: boolean;
    blockedByLocalOnly?: boolean;
    model: string;
  };
  checkedAt: string;
}

export interface AiGenerationResponse {
  text: string;
  source: string;
  sourceType: 'local-llm' | 'external-llm' | 'offline-knowledge' | 'unavailable';
  status: AiEngineState;
  isSimulatedFallback: boolean;
  modelUsed?: string | null;
  latencyMs?: number;
  citations?: CitationReference[];
  retrievalMethod?: RetrievalMethod;
  error?: string;
}

export interface InstitutionConfig {
  id: string;
  name: string;
  abbreviation: string;
  country: string;
  region: string;
  city: string;
  address: string;
  timezone: string;
  currency: string;
  emailDomain?: string;
  supportEmail?: string;
  academicCalendarSummary?: string;
  faculties: string[];
  departments: string[];
  gradingScale: {
    maxCgpa: number;
    passMinimumGpa: number;
  };
  mapConfig: {
    centerLat: number;
    centerLng: number;
    defaultZoom: number;
    campusBoundsLabel?: string;
  };
}
