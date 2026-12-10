import React, { useEffect, useState } from 'react';
import { X, Bot, Check, Server, RefreshCw, Cpu, ShieldCheck, Cloud, Database, Lock } from 'lucide-react';
import type { AiConfig, AiEngineState, UserProfile } from '../types';
import { saveAiConfig, checkAiHealth, type AiHealthClientResult } from '../services/aiService';
import { updateUserProfile } from '../services/db';

interface AiStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiConfig: AiConfig;
  onConfigChange: (config: AiConfig) => void;
  user?: UserProfile | null;
  onUserUpdate?: (user: UserProfile) => void;
}

function getStatusBadgeStyle(status: AiEngineState): string {
  switch (status) {
    case 'Connected and model loaded':
      return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';
    case 'Cloud provider connected':
      return 'bg-blue-500/15 border-blue-500/30 text-blue-300';
    case 'Connected but no model installed':
    case 'Model downloading or loading':
      return 'bg-amber-500/15 border-amber-500/30 text-amber-300';
    case 'Inference failed':
    case 'Model unavailable':
      return 'bg-red-500/15 border-red-500/30 text-red-300';
    case 'Simulated demonstration mode':
      return 'bg-purple-500/15 border-purple-500/30 text-purple-300';
    case 'Offline mode':
    default:
      return 'bg-amber-500/15 border-amber-500/30 text-amber-300';
  }
}

export const AiStatusModal: React.FC<AiStatusModalProps> = ({
  isOpen,
  onClose,
  aiConfig,
  onConfigChange,
  user,
  onUserUpdate,
}) => {
  const [provider, setProvider] = useState<AiConfig['provider']>(aiConfig.provider || 'ollama');
  const [ollamaUrl, setOllamaUrl] = useState(aiConfig.ollamaUrl || 'http://localhost:11434');
  const [localGemmaUrl, setLocalGemmaUrl] = useState(aiConfig.localGemmaUrl || 'http://localhost:8000');
  const [modelName, setModelName] = useState(aiConfig.selectedModel || aiConfig.modelName || 'gemma4');
  const [localOnly, setLocalOnly] = useState<boolean>(
    user?.privacySettings?.localOnlyMode ?? aiConfig.localOnly ?? false
  );
  const [externalAiConsent, setExternalAiConsent] = useState<boolean>(
    user?.privacySettings?.externalAiConsent ?? aiConfig.externalAiConsent ?? false
  );
  const [isTesting, setIsTesting] = useState(false);
  const [healthReport, setHealthReport] = useState<AiHealthClientResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalOnly(user?.privacySettings?.localOnlyMode ?? aiConfig.localOnly ?? false);
    setExternalAiConsent(user?.privacySettings?.externalAiConsent ?? aiConfig.externalAiConsent ?? false);
    checkAiHealth().then(setHealthReport).catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStatus: AiEngineState = healthReport?.status || aiConfig.status || 'Offline mode';
  const effectiveLocalOnly = localOnly || Boolean(healthReport?.localOnlyEnforced);
  const installedOllamaModels = healthReport?.ollama?.models || [];

  const handleSaveAndTest = async () => {
    setIsTesting(true);
    const effectiveConsent = effectiveLocalOnly ? false : externalAiConsent;
    const updated: AiConfig = {
      ...aiConfig,
      provider: effectiveLocalOnly && provider === 'gemini' ? 'ollama' : provider,
      ollamaUrl: ollamaUrl.trim() || 'http://localhost:11434',
      localGemmaUrl: localGemmaUrl.trim() || 'http://localhost:8000',
      modelName: modelName.trim() || 'gemma4',
      selectedModel: modelName.trim() || 'gemma4',
      localOnly: effectiveLocalOnly,
      externalAiConsent: effectiveConsent,
    };

    saveAiConfig(updated);
    onConfigChange(updated);

    if (user && onUserUpdate) {
      const savedUser = await updateUserProfile({
        ...user,
        privacySettings: {
          allowLocationRequests: user.privacySettings?.allowLocationRequests ?? true,
          locationPrecision: user.privacySettings?.locationPrecision ?? 'approximate',
          showEmailPublicly: user.privacySettings?.showEmailPublicly ?? false,
          showAcademicProgressPublicly: user.privacySettings?.showAcademicProgressPublicly ?? false,
          localOnlyMode: effectiveLocalOnly,
          externalAiConsent: effectiveConsent,
        },
      });
      onUserUpdate(savedUser);
    }

    const health = await checkAiHealth();
    setHealthReport(health);
    onConfigChange({
      ...updated,
      isConnected: health.localOnline || (health.externalAvailable && effectiveConsent && !health.localOnlyEnforced),
      activeProviderName: health.provider,
      status: health.status,
      modelLoaded: health.localOnline,
      localOnly: effectiveLocalOnly || health.localOnlyEnforced,
      lastCheckedAt: health.checkedAt || new Date().toISOString(),
    });
    setIsTesting(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#141821] border border-[#2A2E35] w-full max-w-xl rounded-2xl p-6 shadow-2xl relative text-white max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-[#2A2E35] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="p-3 rounded-xl bg-[#F5C518]/15 text-[#F5C518] border border-[#F5C518]/30">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">AI Engine & Privacy Controls</h3>
            <p className="text-xs text-[#9CA3AF]">
              Truthful live engine detection — local GGUF / Ollama first, cloud strictly opt-in
            </p>
          </div>
        </div>

        {/* Truthful 8-state status banner */}
        <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Server className="w-5 h-5 text-[#F5C518] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {healthReport?.provider || aiConfig.activeProviderName}
              </div>
              <div className="text-[11px] text-[#9CA3AF]">
                {healthReport?.activeModel
                  ? `Active Model: ${healthReport.activeModel}`
                  : 'No live LLM active — deterministic offline knowledge base active'}
              </div>
            </div>
          </div>
          <span className={`px-3 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap ${getStatusBadgeStyle(currentStatus)}`}>
            {currentStatus}
          </span>
        </div>

        {/* Probe Breakdown */}
        {healthReport && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-5 text-[11px]">
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#F5C518]" /> Python GGUF
              </div>
              <p className="mt-1 text-[#9CA3AF]">
                {healthReport.localPython?.modelLoading
                  ? 'Loading model into memory...'
                  : healthReport.localPython?.modelLoaded
                  ? `Loaded: ${healthReport.localPython.modelName}`
                  : healthReport.localPython?.reachable
                  ? 'Server running (No .gguf loaded)'
                  : healthReport.localPython?.error || 'Not running'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-emerald-400" /> Ollama
              </div>
              <p className="mt-1 text-[#9CA3AF]">
                {healthReport.ollama?.reachable
                  ? healthReport.ollama.models.length > 0
                    ? `${healthReport.ollama.models.length} model(s) installed`
                    : 'Reachable (0 models pulled)'
                  : healthReport.ollama?.error || 'Not reachable'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-blue-400" /> External Gemini
              </div>
              <p className="mt-1 text-[#9CA3AF]">
                {healthReport.localOnlyEnforced || localOnly
                  ? 'Blocked by LOCAL_ONLY'
                  : healthReport.gemini?.configured
                  ? externalAiConsent
                    ? 'Configured & Consented'
                    : 'Configured (Consent Off)'
                  : 'API key not configured'}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Preferred AI Mode</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as AiConfig['provider'])}
              className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
            >
              <option value="ollama">Ollama Local (Priority) → Fallback Chain</option>
              <option value="local_python">Python Local GGUF Server (Priority)</option>
              <option value="gemini" disabled={effectiveLocalOnly}>
                External Cloud Gemini (Requires Explicit Consent)
              </option>
              <option value="offline">Strict Offline Knowledge Mode (Zero External Calls)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Ollama Loopback URL</label>
              <input
                type="text"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Python Local GGUF URL</label>
              <input
                type="text"
                value={localGemmaUrl}
                onChange={(e) => setLocalGemmaUrl(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Installed Ollama Model</label>
              {installedOllamaModels.length > 0 ? (
                <select
                  value={installedOllamaModels.includes(modelName) ? modelName : installedOllamaModels[0]}
                  onChange={(e) => setModelName(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
                >
                  {installedOllamaModels.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="gemma4"
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Custom Model Tag Override</label>
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="gemma4 / gemma:2b"
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
          </div>

          {/* LOCAL_ONLY Enforcement Toggle */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer">
            <input
              type="checkbox"
              checked={effectiveLocalOnly}
              disabled={Boolean(healthReport?.localOnlyEnforced)}
              onChange={(e) => {
                setLocalOnly(e.target.checked);
                if (e.target.checked) setExternalAiConsent(false);
              }}
              className="mt-0.5 accent-[#F5C518] w-4 h-4"
            />
            <div className="text-[11px] leading-relaxed text-[#D1D5DB]">
              <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Strict Local-Only Mode (LOCAL_ONLY)
              </div>
              Blocks all external cloud AI requests even if an API key is configured. Only local Ollama, local Python GGUF, and IndexedDB knowledge base are permitted.
            </div>
          </label>

          {/* Explicit External AI Consent Toggle */}
          <label
            className={`flex items-start gap-3 p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 ${
              effectiveLocalOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={!effectiveLocalOnly && externalAiConsent}
              disabled={effectiveLocalOnly}
              onChange={(e) => setExternalAiConsent(e.target.checked)}
              className="mt-0.5 accent-[#F5C518] w-4 h-4"
            />
            <div className="text-[11px] leading-relaxed text-[#D1D5DB]">
              <div className="font-bold text-blue-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> External AI Consent (Gemini Cloud)
              </div>
              When checked (and Local-Only Mode is off), prompts leave your device for the server-side Gemini API if local engines are offline. Leave unchecked for 100% on-device privacy.
            </div>
          </label>

          <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-[11px] text-[#9CA3AF]">
            Run <code className="text-[#F5C518]">python local_gemma_server.py</code> with a <code className="text-[#F5C518]">.gguf</code> model in <code className="text-[#F5C518]">./models/</code>, or run <code className="text-[#F5C518]">ollama pull gemma4</code> locally.
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#2A2E35]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#2A2E35] hover:bg-[#343A42] text-xs font-semibold text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSaveAndTest}
            disabled={isTesting}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs cursor-pointer disabled:opacity-50"
          >
            {isTesting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{isTesting ? 'Checking Engines...' : 'Save & Test Connection'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
