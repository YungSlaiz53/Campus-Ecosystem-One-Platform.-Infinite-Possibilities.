import type { University } from '../types';

// Keep Bearer tokens strictly in JavaScript memory (never sessionStorage or localStorage)
let memoryToken: string | null = null;
const ACTIVE_UNIVERSITY_KEY = 'campus_active_university_id';

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function getActiveUniversityId(): string {
  try {
    return localStorage.getItem(ACTIVE_UNIVERSITY_KEY) || 'univ-abu-zaria';
  } catch {
    return 'univ-abu-zaria';
  }
}

export function setActiveUniversityId(universityId: string) {
  try {
    localStorage.setItem(ACTIVE_UNIVERSITY_KEY, universityId);
  } catch {
    // Ignore storage unavailability
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  headers.set('x-university-id', getActiveUniversityId());

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data as T;
}

export async function fetchUniversitiesFromServer(): Promise<University[]> {
  const data = await apiFetch<{ universities: University[] }>('/api/universities');
  return data.universities || [];
}
