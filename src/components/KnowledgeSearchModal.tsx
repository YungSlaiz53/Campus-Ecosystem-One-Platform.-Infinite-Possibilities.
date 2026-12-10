import React, { useState, useEffect } from 'react';
import {
  Search,
  X,
  Database,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Cpu,
  Eye,
  Filter,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import type {
  CitationReference,
  KnowledgeDocument,
  KnowledgeSearchResult,
  KnowledgeCategory,
  RetrievalMethod,
  University,
} from '../types';
import { searchKnowledgeDocsWithRag, getAllKnowledgeDocs } from '../services/db';
import { synthesizeAiSearchAnswer } from '../services/aiService';

interface KnowledgeSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
  university?: University | null;
}

const PRESET_QUERIES = [
  'Where is the Faculty of Engineering?',
  'Show me the student handbook.',
  'When does registration close?',
  'Where is Senate Building?',
  'What are the hostel regulations?',
  'How do I apply for SIWES?',
];

const CATEGORIES: KnowledgeCategory[] = [
  'Student Handbook',
  'Academic Calendar',
  'Faculties',
  'Courses',
  'Campus Maps',
  'Hostel Information',
  'Emergency Contacts',
  'Academic PDFs',
  'Departments',
  'Regulations',
  'Notices',
  'FAQs',
  'Career Resources',
  'Campus Services',
  'Staff Directory',
];

export const KnowledgeSearchModal: React.FC<KnowledgeSearchModalProps> = ({
  isOpen,
  onClose,
  initialQuery = '',
  university,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchResults, setSearchResults] = useState<KnowledgeSearchResult[]>([]);
  const [allDocs, setAllDocs] = useState<KnowledgeDocument[]>([]);
  const [aiAnswer, setAiAnswer] = useState<{
    text: string;
    source: string;
    hasOutdatedWarning: boolean;
    citations?: CitationReference[];
    retrievalMethod?: RetrievalMethod;
  } | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocument | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadDocs();
      if (initialQuery) {
        setQuery(initialQuery);
        handleSearch(initialQuery);
      }
    }
  }, [isOpen, initialQuery, university?.id]);

  const loadDocs = async () => {
    const docs = await getAllKnowledgeDocs(university?.id);
    setAllDocs(docs);
  };

  const handleSearch = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setAiAnswer(null);
      return;
    }

    setIsSearching(true);
    setAiAnswer(null);

    try {
      const { results, retrieval } = await searchKnowledgeDocsWithRag(searchQuery, university?.id);
      const filteredResults =
        selectedCategory === 'All' ? results : results.filter((r) => r.document.category === selectedCategory);

      setSearchResults(filteredResults);

      const formatted = filteredResults.map((r) => ({
        documentId: r.document.id,
        title: r.document.title,
        category: r.document.category,
        source: r.document.source,
        summary: r.document.summary,
        matchingExcerpt: r.matchingExcerpt,
        institution: r.document.institution,
        academicSession: r.document.academicSession,
        reviewStatus: r.document.reviewStatus,
        lastVerifiedAt: r.document.lastVerifiedAt,
        pageNumber: r.pageNumber,
        citations: r.citations,
        retrievalMethod: r.retrievalMethod || retrieval.retrievalMethod,
      }));

      const answer = await synthesizeAiSearchAnswer(searchQuery, formatted);
      setAiAnswer(answer);
    } catch (e) {
      console.error('Knowledge search error:', e);
    } finally {
      setIsSearching(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-[#12161F] border border-[#2A3447] w-full max-w-4xl max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-[#2A3447] flex items-center justify-between bg-[#181E2A]">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[#F5C518]/10 text-[#F5C518] rounded-xl border border-[#F5C518]/30">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold text-white">
                  {university?.abbreviation || 'Campus'} Knowledge Search
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Offline Ready</span>
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                Tenant-scoped repository with provenance dates and verification alerts
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 border-b border-[#2A3447] bg-[#12161F] space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch(query);
            }}
            className="relative flex items-center"
          >
            <Search className="w-5 h-5 absolute left-4 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value) handleSearch('');
              }}
              placeholder="Ask about university policies, handbooks, faculties, hostels, or deadlines..."
              className="w-full bg-[#181E2A] text-white placeholder-gray-500 pl-12 pr-32 py-3.5 rounded-xl border border-[#2A3447] focus:outline-none focus:border-[#F5C518] text-sm"
              autoFocus
            />
            <button
              type="submit"
              disabled={isSearching}
              className="absolute right-2.5 px-4 py-2 bg-[#F5C518] hover:bg-[#d9ae14] text-[#0B0D11] text-xs font-semibold rounded-lg flex items-center space-x-1.5"
            >
              {isSearching ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Search</span>
                </>
              )}
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_QUERIES.map((preset, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setQuery(preset);
                  handleSearch(preset);
                }}
                className="px-2.5 py-1 bg-[#1A2232] hover:bg-[#2A3447] text-gray-300 hover:text-white text-xs rounded-lg border border-[#2A3447]"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2 overflow-x-auto pb-1">
            <span className="text-xs text-gray-400 font-medium flex items-center space-x-1 shrink-0">
              <Filter className="w-3 h-3" />
              <span>Category:</span>
            </span>
            <button
              onClick={() => {
                setSelectedCategory('All');
                if (query) handleSearch(query);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                selectedCategory === 'All' ? 'bg-[#F5C518] text-[#0B0D11]' : 'bg-[#181E2A] text-gray-400 border border-[#2A3447]'
              }`}
            >
              All ({allDocs.length})
            </button>
            {CATEGORIES.map((cat) => {
              const count = allDocs.filter((d) => d.category === cat).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    if (query) handleSearch(query);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                    selectedCategory === cat ? 'bg-[#F5C518] text-[#0B0D11]' : 'bg-[#181E2A] text-gray-400 border border-[#2A3447]'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {aiAnswer && (
            <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-[#F5C518]/30 rounded-xl p-4 text-sm text-gray-200 space-y-3">
              {aiAnswer.hasOutdatedWarning && (
                <div className="p-2.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Notice: One or more matched sources are flagged Needs Review or Outdated — verify current session rules with your Registry.</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5C518]/20 pb-2">
                <div className="flex items-center space-x-2 text-[#F5C518] font-semibold text-xs">
                  <Cpu className="w-4 h-4" />
                  <span>Grounded Answer</span>
                  {aiAnswer.retrievalMethod && aiAnswer.retrievalMethod !== 'none' && (
                    <span className="px-2 py-0.5 text-[10px] rounded bg-[#181E2A] border border-[#2A3447] text-gray-300">
                      {aiAnswer.retrievalMethod === 'ollama-embeddings' ? 'Local Embeddings' : 'Lexical BM25'}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-gray-400">{aiAnswer.source}</span>
              </div>
              <p className="leading-relaxed whitespace-pre-line text-white text-xs">{aiAnswer.text}</p>
              {aiAnswer.citations && aiAnswer.citations.length > 0 && (
                <div className="pt-2 border-t border-[#F5C518]/15 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#F5C518] font-semibold">
                    Verified Citations ({aiAnswer.citations.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {aiAnswer.citations.slice(0, 4).map((cit, idx) => (
                      <div key={`${cit.documentId}-${idx}`} className="p-2 rounded-lg bg-[#12161F] border border-[#2A3447] text-[11px] space-y-0.5">
                        <div className="font-semibold text-white truncate">{cit.title}</div>
                        <div className="text-gray-400">
                          {cit.source}
                          {cit.pageNumber ? ` • Page ${cit.pageNumber}` : ''}
                          {cit.section ? ` • ${cit.section}` : ''}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          Updated: {cit.updatedAt?.split('T')[0] || 'N/A'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Matching Knowledge Documents ({searchResults.length})
              </h3>
              {searchResults.map((res) => (
                <div key={res.document.id} className="p-4 bg-[#181E2A] border border-[#2A3447] rounded-xl space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#F5C518]/10 text-[#F5C518] rounded border border-[#F5C518]/20">
                          {res.document.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                            res.document.reviewStatus === 'Verified'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {res.document.reviewStatus} • {res.document.academicSession}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          v{res.document.version} • Verified {res.document.lastVerifiedAt}
                        </span>
                      </div>
                      <h4
                        onClick={() => setSelectedDoc(res.document)}
                        className="text-sm font-bold text-white hover:text-[#F5C518] cursor-pointer"
                      >
                        {res.document.title}
                      </h4>
                      <div className="text-[11px] text-gray-400">
                        {res.document.institution} • {res.document.source}
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedDoc(res.document)}
                      className="p-2 text-gray-300 bg-[#12161F] border border-[#2A3447] rounded-lg text-xs flex items-center gap-1 shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  </div>

                  <div className="p-3 bg-[#12161F] rounded-lg border border-[#2A3447]/60 text-xs text-gray-300 italic">
                    "{res.matchingExcerpt}"
                  </div>
                </div>
              ))}
            </div>
          )}

          {!query && (
            <div className="p-8 text-center space-y-4 bg-[#181E2A]/50 border border-[#2A3447] rounded-xl">
              <BookOpen className="w-8 h-8 text-[#F5C518] mx-auto" />
              <div>
                <h3 className="text-base font-bold text-white">
                  {university?.name || 'University'} Offline Knowledge Base
                </h3>
                <p className="text-xs text-gray-400 max-w-md mx-auto mt-1">
                  Search handbooks, calendars, course guides, hostel policies, and emergency contacts — all stored locally for offline use.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedDoc && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="bg-[#12161F] border border-[#2A3447] w-full max-w-3xl max-h-[85vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-[#2A3447] flex items-center justify-between bg-[#181E2A]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 text-xs font-semibold bg-[#F5C518]/10 text-[#F5C518] rounded">
                    {selectedDoc.category}
                  </span>
                  <span className="px-2 py-0.5 text-xs bg-emerald-500/15 text-emerald-300 rounded">
                    {selectedDoc.reviewStatus} • {selectedDoc.academicSession}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1">{selectedDoc.title}</h3>
                <p className="text-xs text-gray-400">
                  {selectedDoc.institution} • Source: {selectedDoc.source} • Verified {selectedDoc.lastVerifiedAt}
                </p>
              </div>
              <button onClick={() => setSelectedDoc(null)} className="p-2 text-gray-400 hover:text-white rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="p-4 bg-[#181E2A] rounded-xl border border-[#2A3447] space-y-1">
                <h4 className="text-xs font-semibold text-[#F5C518] uppercase">Summary</h4>
                <p className="text-sm text-gray-200">{selectedDoc.summary}</p>
              </div>
              <pre className="p-4 bg-[#0B0D11] rounded-xl border border-[#2A3447] text-xs text-gray-300 font-mono whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                {selectedDoc.content}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
