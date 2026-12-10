export interface UrlValidationOptions {
  allowedHosts?: string[];
  allowPrivateNetwork?: boolean;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function parseIpv4Octets(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isDisallowedIpAddress(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();

  // IPv4 checks
  const octets = parseIpv4Octets(host);
  if (octets) {
    const [a, b] = octets;
    // Loopback 127.0.0.0/8 is allowed separately via LOOPBACK_HOSTS for exact 127.0.0.1
    if (a === 127) return host !== '127.0.0.1';
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 cloud metadata & link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  // IPv6 private, link-local, or mapped loopback checks
  if (host.includes(':')) {
    if (host === '::1') return false;
    if (host === '::' || host === '::0') return true;
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true;
    if (host.startsWith('::ffff:')) return true;
  }

  return false;
}

export function parseAllowedHostsEnv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Validates user/client-supplied inference endpoints (Ollama / Python GGUF).
 * By default restricts strictly to loopback HTTP/HTTPS endpoints unless an explicit
 * host allowlist entry is provided via ALLOWED_INFERENCE_HOSTS.
 */
export function validateInferenceEndpoint(
  rawUrl: string | undefined | null,
  options: UrlValidationOptions = {}
): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, reason: 'Inference endpoint URL is empty.' };
  }

  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Inference endpoint is not a valid URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http:// and https:// protocols are permitted for inference endpoints.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Embedded URL credentials are not permitted.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const normalizedAllowed = new Set((options.allowedHosts || []).map((h) => h.toLowerCase()));

  if (hostname === '169.254.169.254' || hostname === 'metadata.google.internal') {
    return { valid: false, reason: 'Cloud metadata endpoints are strictly blocked.' };
  }

  const isLoopback = LOOPBACK_HOSTS.has(hostname);
  const isExplicitlyAllowed = normalizedAllowed.has(hostname);

  if (!isLoopback && !isExplicitlyAllowed) {
    if (!options.allowPrivateNetwork || isDisallowedIpAddress(hostname)) {
      return {
        valid: false,
        reason: `Host "${hostname}" is not permitted. Only loopback addresses (localhost, 127.0.0.1, ::1) or hosts listed in ALLOWED_INFERENCE_HOSTS are allowed.`,
      };
    }
  }

  if (isDisallowedIpAddress(hostname) && !isExplicitlyAllowed) {
    return { valid: false, reason: `Private or link-local IP "${hostname}" is blocked.` };
  }

  const normalizedUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`.replace(/\/+$/, '');
  return {
    valid: true,
    normalizedUrl,
    hostname,
  };
}
