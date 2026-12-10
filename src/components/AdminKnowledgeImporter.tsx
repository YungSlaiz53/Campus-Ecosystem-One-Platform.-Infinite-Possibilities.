import React, { useState, useEffect } from 'react';
import {
  Upload,
  Database,
  FileText,
  Sparkles,
  CheckCircle2,
  Trash2,
  Edit2,
  RefreshCw,
  Search,
  Plus,
  Layers,
  HardDrive,
  Globe,
  X,
  BookOpen,
  AlertTriangle,
} from 'lucide-react';
import type { DocumentPageInput, KnowledgeDocument, KnowledgeCategory, KnowledgeReviewStatus, University } from '../types';
import {
  getAllKnowledgeDocs,
  saveKnowledgeDoc,
  deleteKnowledgeDoc,
  updateKnowledgeDocStatus,
  resetKnowledgeBaseToPreset,
  addSystemLog,
} from '../services/db';
import { processDocumentWithAi } from '../services/aiService';
import { extractDocumentFromFile } from '../utils/documentExtractor';

interface AdminKnowledgeImporterProps {
  university?: University | null;
}

const CATEGORIES: KnowledgeCategory[] = [
  'Academic PDFs',
  'Student Handbook',
  'Academic Calendar',
  'Campus Maps',
  'Buildings',
  'Faculties',
  'Departments',
  'Courses',
  'Regulations',
  'Notices',
  'FAQs',
  'Hostel Information',
  'Career Resources',
  'Emergency Contacts',
  'Campus Services',
  'Staff Directory',
];

export const AdminKnowledgeImporter: React.FC<AdminKnowledgeImporterProps> = ({ university }) => {
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Upload Form State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<KnowledgeCategory>('Academic PDFs');
  const [docFileType, setDocFileType] = useState<'PDF' | 'DOCX' | 'XLSX' | 'CSV' | 'JSON' | 'IMAGE' | 'TEXT'>('PDF');
  const [docSource, setDocSource] = useState(`${university?.abbreviation || 'University'} Directorate / Admin Upload`);
  const [docInstitution, setDocInstitution] = useState(university?.name || 'Ahmadu Bello University, Zaria');
  const [docSession, setDocSession] = useState('2025/2026');
  const [docVersion, setDocVersion] = useState('1.0');
  const [docReviewStatus, setDocReviewStatus] = useState<KnowledgeReviewStatus>('Verified');
  const [docPublishedAt, setDocPublishedAt] = useState(new Date().toISOString().split('T')[0]);
  const [docLastVerifiedAt, setDocLastVerifiedAt] = useState(new Date().toISOString().split('T')[0]);
  const [docContent, setDocContent] = useState('');
  const [extractedPages, setExtractedPages] = useState<DocumentPageInput[]>([]);
  const [extractedHash, setExtractedHash] = useState<string | undefined>(undefined);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);

  const [editingDoc, setEditingDoc] = useState<KnowledgeDocument | null>(null);

  useEffect(() => {
    loadDocs();
  }, [university?.id]);

  const loadDocs = async () => {
    const data = await getAllKnowledgeDocs(university?.id);
    setDocs(data);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtractionError(null);
    setIsParsingFile(true);
    setDocTitle(file.name.replace(/\.[^/.]+$/, ''));

    try {
      const extracted = await extractDocumentFromFile(file);
      setDocFileType(extracted.fileType === 'TEXT' ? 'TEXT' : extracted.fileType);
      setDocContent(extracted.text);
      setExtractedPages(extracted.pages);
      setExtractedHash(extracted.contentHash);
      const warnSuffix = extracted.warnings.length > 0 ? ` (${extracted.warnings[0]})` : '';
      setStatusMessage(
        `Extracted ${extracted.wordCount} words across ${extracted.pageCount} page(s) from "${file.name}".${warnSuffix}`
      );
    } catch (err: any) {
      const msg = err?.message || `Failed to extract text from "${file.name}".`;
      setExtractionError(msg);
      setDocContent('');
      setExtractedPages([]);
      setExtractedHash(undefined);
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleImportDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) {
      setStatusMessage('Please provide a title and document content.');
      return;
    }

    setIsProcessing(true);
    setStatusMessage('Indexing and extracting summary...');

    try {
      const aiResult = await processDocumentWithAi(docTitle, docContent, docFileType);
      const now = new Date().toISOString();

      const newDoc: KnowledgeDocument = {
        id: editingDoc ? editingDoc.id : `kb-${Date.now()}`,
        universityId: university?.id || editingDoc?.universityId || 'univ-abu-zaria',
        institution: docInstitution.trim() || university?.name || 'University',
        title: docTitle.trim(),
        category: docCategory,
        fileType: docFileType,
        content: docContent.trim(),
        summary: aiResult.summary,
        keyTerms: aiResult.keyTerms,
        source: docSource.trim() || 'Admin Knowledge Importer',
        publishedAt: docPublishedAt || now.split('T')[0],
        lastVerifiedAt: docLastVerifiedAt || now.split('T')[0],
        academicSession: docSession.trim() || 'Current Session',
        reviewStatus: docReviewStatus,
        version: docVersion.trim() || '1.0',
        fileSize: `${(docContent.length / 1024).toFixed(1)} KB`,
        uploadedAt: editingDoc ? editingDoc.uploadedAt : now,
        updatedAt: now,
        indexingStatus: 'Indexed',
        contentHash: extractedHash,
        pageCount: extractedPages.length || 1,
      };

      const saved = await saveKnowledgeDoc(newDoc, {
        pages: extractedPages,
        allowDuplicateUpdate: Boolean(editingDoc),
      });

      if (saved.duplicateDetected) {
        setStatusMessage(
          `Duplicate document detected: identical content already exists under "${saved.title}".`
        );
        setIsProcessing(false);
        return;
      }

      await addSystemLog(
        editingDoc ? 'KNOWLEDGE_DOC_UPDATED' : 'KNOWLEDGE_DOC_IMPORTED',
        `Indexed "${saved.title}" (${saved.reviewStatus}, ${saved.academicSession}, ${saved.chunkCount || 1} chunks)`
      );

      setStatusMessage(
        `Successfully indexed "${saved.title}" (${saved.reviewStatus}, ${saved.chunkCount || 1} grounded chunks).`
      );
      setShowUploadModal(false);
      setExtractedPages([]);
      setExtractedHash(undefined);
      setExtractionError(null);
      resetForm();
      await loadDocs();
    } catch (err) {
      console.error('Import error:', err);
      setStatusMessage('Error indexing document.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    await deleteKnowledgeDoc(id);
    await addSystemLog('KNOWLEDGE_DOC_DELETED', `Deleted knowledge document: ${title}`);
    setConfirmDeleteId(null);
    await loadDocs();
    setStatusMessage(`Deleted "${title}" from repository.`);
  };

  const handleStatusChange = async (doc: KnowledgeDocument, status: KnowledgeReviewStatus) => {
    await updateKnowledgeDocStatus(doc.id, status);
    await loadDocs();
    setStatusMessage(`Marked "${doc.title}" as ${status}.`);
  };

  const handleReindexDoc = async (doc: KnowledgeDocument) => {
    setIsProcessing(true);
    setStatusMessage(`Re-indexing "${doc.title}"...`);
    try {
      const aiResult = await processDocumentWithAi(doc.title, doc.content, doc.fileType);
      const updatedDoc: KnowledgeDocument = {
        ...doc,
        summary: aiResult.summary,
        keyTerms: aiResult.keyTerms,
        category: aiResult.category || doc.category,
        updatedAt: new Date().toISOString(),
        indexingStatus: 'Indexed',
      };
      await saveKnowledgeDoc(updatedDoc);
      await loadDocs();
      setStatusMessage(`Successfully re-indexed "${doc.title}".`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSyncPublicABUSources = async () => {
    setIsProcessing(true);
    setStatusMessage('Refreshing official preset knowledge records...');
    try {
      await resetKnowledgeBaseToPreset();
      await addSystemLog('KNOWLEDGE_BASE_SYNCED', 'Refreshed official ABU preset bundle.');
      await loadDocs();
      setStatusMessage('Knowledge Base preset records refreshed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const resetForm = () => {
    setDocTitle('');
    setDocCategory('Academic PDFs');
    setDocFileType('PDF');
    setDocSource(`${university?.abbreviation || 'University'} Directorate / Admin Upload`);
    setDocInstitution(university?.name || 'Ahmadu Bello University, Zaria');
    setDocSession('2025/2026');
    setDocVersion('1.0');
    setDocReviewStatus('Verified');
    setDocPublishedAt(new Date().toISOString().split('T')[0]);
    setDocLastVerifiedAt(new Date().toISOString().split('T')[0]);
    setDocContent('');
    setEditingDoc(null);
  };

  const openEditModal = (doc: KnowledgeDocument) => {
    setEditingDoc(doc);
    setDocTitle(doc.title);
    setDocCategory(doc.category);
    setDocFileType(doc.fileType);
    setDocSource(doc.source);
    setDocInstitution(doc.institution);
    setDocSession(doc.academicSession);
    setDocVersion(doc.version);
    setDocReviewStatus(doc.reviewStatus);
    setDocPublishedAt(doc.publishedAt);
    setDocLastVerifiedAt(doc.lastVerifiedAt);
    setDocContent(doc.content);
    setShowUploadModal(true);
  };

  const filteredDocs = docs.filter((d) => {
    const matchesCategory = selectedCategoryFilter === 'All' || d.category === selectedCategoryFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      d.title.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q) || d.source.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const totalStorageKb = docs.reduce((acc, d) => acc + d.content.length / 1024, 0);

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col md:flex-row md:items-center justify-between p-6 bg-[#141821] border border-[#2A2E35] rounded-2xl gap-4">
        <div className="flex items-center space-x-4">
          <div className="p-3 bg-[#F5C518]/10 text-[#F5C518] rounded-xl border border-[#F5C518]/30">
            <Database className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">
              {university?.abbreviation || 'University'} Knowledge Base & Provenance Manager
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              Import and audit handbooks, calendars, policies & directories with session dates and verification statuses.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncPublicABUSources}
            disabled={isProcessing}
            className="px-4 py-2 bg-[#0B0D11] hover:bg-[#1C2230] text-gray-200 border border-[#2A2E35] rounded-xl text-xs font-semibold flex items-center gap-2"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            <span>Reset Preset Records</span>
          </button>
          <button
            onClick={() => {
              resetForm();
              setShowUploadModal(true);
            }}
            className="px-4 py-2 bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] rounded-xl text-xs font-bold flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Import Document</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 bg-[#141821] border border-[#F5C518]/30 rounded-xl flex items-center justify-between text-xs text-[#F5C518]">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-[#141821] border border-[#2A2E35] rounded-xl">
          <div className="flex items-center justify-between text-[#9CA3AF] mb-1 text-xs">
            <span>Indexed Docs</span>
            <FileText className="w-4 h-4 text-[#F5C518]" />
          </div>
          <div className="text-2xl font-bold">{docs.length}</div>
        </div>
        <div className="p-4 bg-[#141821] border border-[#2A2E35] rounded-xl">
          <div className="flex items-center justify-between text-[#9CA3AF] mb-1 text-xs">
            <span>Verified Docs</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400">
            {docs.filter((d) => d.reviewStatus === 'Verified').length}
          </div>
        </div>
        <div className="p-4 bg-[#141821] border border-[#2A2E35] rounded-xl">
          <div className="flex items-center justify-between text-[#9CA3AF] mb-1 text-xs">
            <span>Needs Review / Outdated</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400">
            {docs.filter((d) => d.reviewStatus !== 'Verified').length}
          </div>
        </div>
        <div className="p-4 bg-[#141821] border border-[#2A2E35] rounded-xl">
          <div className="flex items-center justify-between text-[#9CA3AF] mb-1 text-xs">
            <span>Offline Repository</span>
            <HardDrive className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold">{totalStorageKb.toFixed(1)} KB</div>
        </div>
      </div>

      <div className="p-5 bg-[#141821] border border-[#2A2E35] rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#2A2E35] pb-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search knowledge documents..."
              className="w-full bg-[#0B0D11] text-white pl-9 pr-3 py-2 rounded-xl border border-[#2A2E35] text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedCategoryFilter('All')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                selectedCategoryFilter === 'All' ? 'bg-[#F5C518] text-[#0B0D11] font-bold' : 'bg-[#0B0D11] text-[#9CA3AF]'
              }`}
            >
              All ({docs.length})
            </button>
            {CATEGORIES.map((cat) => {
              const count = docs.filter((d) => d.category === cat).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap ${
                    selectedCategoryFilter === cat ? 'bg-[#F5C518] text-[#0B0D11] font-bold' : 'bg-[#0B0D11] text-[#9CA3AF]'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          {filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-[#9CA3AF] bg-[#0B0D11] rounded-xl space-y-2 text-xs">
              <BookOpen className="w-7 h-7 mx-auto text-gray-500" />
              <p>No knowledge documents found.</p>
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <div key={doc.id} className="p-4 bg-[#0B0D11] border border-[#2A2E35] rounded-xl space-y-2.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#F5C518]/10 text-[#F5C518] rounded border border-[#F5C518]/20">
                        {doc.category}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-mono text-gray-300 bg-[#141821] rounded">
                        v{doc.version} • {doc.academicSession}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                          doc.reviewStatus === 'Verified'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : doc.reviewStatus === 'Needs Review'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-red-500/15 text-red-300 border-red-500/30'
                        }`}
                      >
                        {doc.reviewStatus}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white">{doc.title}</h3>
                    <div className="text-[11px] text-[#9CA3AF]">
                      {doc.institution} • Source: {doc.source} • Verified: {doc.lastVerifiedAt}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={doc.reviewStatus}
                      onChange={(e) => handleStatusChange(doc, e.target.value as KnowledgeReviewStatus)}
                      className="bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      <option value="Verified">Verified</option>
                      <option value="Needs Review">Needs Review</option>
                      <option value="Outdated">Outdated</option>
                    </select>
                    <button
                      onClick={() => handleReindexDoc(doc)}
                      disabled={isProcessing}
                      className="p-2 text-gray-300 bg-[#141821] border border-[#2A2E35] rounded-lg text-xs"
                      title="Re-index summary"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => openEditModal(doc)}
                      className="p-2 text-gray-300 bg-[#141821] border border-[#2A2E35] rounded-lg text-xs"
                      title="Edit Document"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === doc.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDelete(doc.id, doc.title)}
                          className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-bold"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded bg-[#2A2E35] text-white text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(doc.id)}
                        className="p-2 text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg text-xs"
                        title="Delete Document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-gray-300 bg-[#141821] p-2.5 rounded-lg border border-[#2A2E35]">{doc.summary}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Upload & Edit Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-[#141821] border border-[#2A2E35] w-full max-w-2xl rounded-2xl flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#2A2E35] flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingDoc ? 'Edit Knowledge Document' : 'Import Knowledge Document'}
              </h3>
              <button onClick={() => setShowUploadModal(false)} className="p-1 text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportDocument} className="p-5 space-y-3 overflow-y-auto max-h-[75vh] text-xs">
              <div className="p-3 border border-dashed border-[#2A2E35] rounded-xl bg-[#0B0D11] text-center space-y-1.5">
                <label className="text-[#F5C518] font-bold cursor-pointer hover:underline">
                  {isParsingFile ? 'Extracting document text...' : 'Select File (.pdf, .docx, .txt, .md, .csv, .json)'}
                  <input type="file" accept=".pdf,.docx,.csv,.json,.txt,.md" onChange={handleFileUpload} className="hidden" />
                </label>
                {extractionError && (
                  <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
                    {extractionError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Title *</label>
                  <input type="text" required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Category *</label>
                  <select value={docCategory} onChange={(e) => setDocCategory(e.target.value as KnowledgeCategory)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Institution</label>
                  <input type="text" value={docInstitution} onChange={(e) => setDocInstitution(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Source Office</label>
                  <input type="text" value={docSource} onChange={(e) => setDocSource(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Academic Session</label>
                  <input type="text" value={docSession} onChange={(e) => setDocSession(e.target.value)} placeholder="2025/2026" className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Review Status</label>
                  <select value={docReviewStatus} onChange={(e) => setDocReviewStatus(e.target.value as KnowledgeReviewStatus)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
                    <option value="Verified">Verified</option>
                    <option value="Needs Review">Needs Review</option>
                    <option value="Outdated">Outdated</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Version</label>
                  <input type="text" value={docVersion} onChange={(e) => setDocVersion(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">Last Verified Date</label>
                  <input type="date" value={docLastVerifiedAt} onChange={(e) => setDocLastVerifiedAt(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                </div>
              </div>

              <div>
                <label className="block text-[#9CA3AF] mb-1">Content *</label>
                <textarea rows={6} required value={docContent} onChange={(e) => setDocContent(e.target.value)} className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white font-mono" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowUploadModal(false)} className="px-4 py-2 rounded-xl bg-[#2A2E35] text-white">
                  Cancel
                </button>
                <button type="submit" disabled={isProcessing} className="px-5 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {isProcessing ? 'Indexing...' : editingDoc ? 'Update & Index' : 'Import & Index'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
