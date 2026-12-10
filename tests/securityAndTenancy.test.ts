import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createCampusApp } from '../server/app';

describe('Security, Authentication, SSRF Protection, MCP & Multi-University Tenant Isolation', () => {
  let server: Server;
  let baseUrl: string;
  let storePath: string;
  let adminToken: string;
  let secondUniId: string;
  let abuStudentToken: string;
  let secondUniStudentToken: string;
  let secondUniStudentId: string;

  before(async () => {
    storePath = path.join(os.tmpdir(), `campus-sec-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    const { app } = createCampusApp({ storePath, disableRateLimit: true });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
  });

  async function req(p: string, init: RequestInit = {}, token?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${p}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('disables public admin registration and rejects empty or wrong login passwords', async () => {
    const boot = await req('/api/auth/bootstrap-status');
    assert.equal(boot.status, 200);
    assert.equal(boot.data.needsInitialAdmin, false);
    assert.equal(boot.data.adminClaimed, true);

    const claimDisabled = await req('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Rogue Admin',
        regNumber: 'ADM-ROGUE',
        password: 'StrongAdminPassword!2026',
      }),
    });
    assert.equal(claimDisabled.status, 403);

    // Reject empty or invalid credentials
    const badLogin1 = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ regNumber: 'ADMIN-001', password: '' }),
    });
    assert.equal(badLogin1.status, 400);

    const badLogin2 = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ regNumber: 'CAMPAD01', password: 'wrong-password' }),
    });
    assert.equal(badLogin2.status, 401);
  });

  it('authenticates the unique administrator login CAMPAD01 via unified login route', async () => {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        regNumber: 'CAMPAD01',
        password: '1234567890',
        universityId: 'univ-abu-zaria',
      }),
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);
    assert.equal(login.data.user.role, 'admin');
    assert.equal(login.data.user.regNumber, 'CAMPAD01');
    assert.equal('passwordHash' in login.data.user, false);
    adminToken = login.data.token;
  });

  it('onboards a second university and enforces strict zeroed CGPA & tenant isolation', async () => {
    const onboard = await req(
      '/api/universities/onboard',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Lagos Tech University',
          abbreviation: 'LTU',
          country: 'Nigeria',
          city: 'Lagos',
          faculties: ['Computing'],
          departments: ['Software Engineering'],
          courses: ['CSC101'],
          mapConfig: { centerLat: 6.5244, centerLng: 3.3792, defaultZoom: 16 },
          initialLocations: [
            {
              name: 'LTU Innovation Hub',
              code: 'LTU-IH',
              category: 'Department',
              latitude: 6.525,
              longitude: 3.38,
            },
          ],
          initialKnowledge: [
            {
              title: 'LTU Student Handbook',
              content: 'Welcome to Lagos Tech University student regulations.',
              academicSession: '2025/2026',
            },
          ],
        }),
      },
      adminToken
    );

    assert.equal(onboard.status, 201);
    secondUniId = onboard.data.university.id;
    assert.ok(secondUniId.startsWith('univ-ltu'));

    // Register student at ABU Zaria
    const abuReg = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Amina Yusuf',
        regNumber: 'U24CS1001',
        password: 'StudentPass!2026',
        universityId: 'univ-abu-zaria',
        department: 'Computer Science',
      }),
    });
    assert.equal(abuReg.status, 201);
    abuStudentToken = abuReg.data.token;
    assert.equal(abuReg.data.user.cgpa, 0);
    assert.equal(abuReg.data.user.completedSemesters, 0);
    assert.equal(abuReg.data.user.points, 0);

    // Register student at LTU
    const ltuReg = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Tunde Adeyemi',
        regNumber: 'LTU24001',
        password: 'StudentPass!2026',
        universityId: secondUniId,
        department: 'Software Engineering',
      }),
    });
    assert.equal(ltuReg.status, 201);
    secondUniStudentToken = ltuReg.data.token;
    secondUniStudentId = ltuReg.data.user.id;

    // Cross-tenant isolation: LTU student requesting ABU locations via query param stays locked to LTU
    const locsRes = await req('/api/campus-locations?universityId=univ-abu-zaria', {}, secondUniStudentToken);
    assert.equal(locsRes.status, 200);
    assert.ok(locsRes.data.locations.every((l: any) => l.universityId === secondUniId));
    assert.ok(locsRes.data.locations.some((l: any) => l.name === 'LTU Innovation Hub'));

    // Knowledge isolation
    const kbRes = await req('/api/knowledge?universityId=univ-abu-zaria', {}, secondUniStudentToken);
    assert.equal(kbRes.status, 200);
    assert.ok(kbRes.data.documents.every((d: any) => d.universityId === secondUniId));

    // Friend search isolation: ABU student cannot see LTU student
    const friendSearch = await req('/api/friends/search?q=Tunde', {}, abuStudentToken);
    assert.equal(friendSearch.status, 200);
    assert.equal(friendSearch.data.candidates.length, 0);

    // Help desk privacy: ABU student creates ticket; LTU student cannot access it
    const hdCreate = await req(
      '/api/helpdesk',
      {
        method: 'POST',
        body: JSON.stringify({
          department: 'Student Affairs',
          subject: 'Private Transcript Question',
          details: 'Need help verifying course registration.',
        }),
      },
      abuStudentToken
    );
    assert.equal(hdCreate.status, 201);

    const hdLtu = await req('/api/helpdesk', {}, secondUniStudentToken);
    assert.equal(hdLtu.status, 200);
    assert.equal(hdLtu.data.requests.length, 0);

    const hdCrossRespond = await req(
      `/api/helpdesk/${hdCreate.data.request.id}/respond`,
      { method: 'POST', body: JSON.stringify({ text: 'Unauthorized peek' }) },
      secondUniStudentToken
    );
    assert.equal(hdCrossRespond.status, 404);
    assert.ok(secondUniStudentId);
  });

  it('rejects SSRF inference URLs on /api/ai/generate and exposes read-only RAG & MCP routes', async () => {
    const ssrfAttempt = await req(
      '/api/ai/generate',
      {
        method: 'POST',
        body: JSON.stringify({
          prompt: 'Test SSRF protection',
          ollamaUrl: 'http://169.254.169.254/latest/meta-data/',
        }),
      },
      abuStudentToken
    );
    assert.equal(ssrfAttempt.status, 400);
    assert.ok(ssrfAttempt.data.error);

    const ragQuery = await req(
      '/api/rag/query',
      {
        method: 'POST',
        body: JSON.stringify({
          query: 'Kashim Ibrahim Library',
          universityId: 'univ-abu-zaria',
          topK: 3,
        }),
      },
      abuStudentToken
    );
    assert.equal(ragQuery.status, 200);
    assert.equal(typeof ragQuery.data.hasCoverage, 'boolean');

    const mcpTools = await req('/api/mcp/tools', {}, abuStudentToken);
    assert.equal(mcpTools.status, 200);
    assert.ok(Array.isArray(mcpTools.data.tools));
    assert.equal(mcpTools.data.tools.length, 5);

    const mcpCall = await req(
      '/api/mcp/call',
      {
        method: 'POST',
        body: JSON.stringify({
          tool: 'find_campus_facility',
          args: { query: 'Suleiman', universityId: 'univ-abu-zaria' },
        }),
      },
      abuStudentToken
    );
    assert.equal(mcpCall.status, 200);
    assert.ok(mcpCall.data.result.count >= 1);

    const mcpBlocked = await req(
      '/api/mcp/call',
      {
        method: 'POST',
        body: JSON.stringify({ tool: 'delete_all_users', args: {} }),
      },
      abuStudentToken
    );
    assert.equal(mcpBlocked.status, 404);
  });

  it('prevents non-admins from posting Official announcements and allows admins', async () => {
    const studentOfficial = await req(
      '/api/announcements',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Fake Official Closure',
          content: 'School closed tomorrow.',
          category: 'Official',
          isOfficial: true,
        }),
      },
      abuStudentToken
    );
    assert.equal(studentOfficial.status, 403);

    const adminOfficial = await req(
      '/api/announcements',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Verified Semester Dates',
          content: 'Examinations begin as published by Senate.',
          category: 'Official',
          isOfficial: true,
        }),
      },
      adminToken
    );
    assert.equal(adminOfficial.status, 201);
    assert.equal(adminOfficial.data.announcement.isOfficial, true);
  });

  it('supports JSON data export and permanent account deletion', async () => {
    const exported = await req('/api/users/me/export', {}, secondUniStudentToken);
    assert.equal(exported.status, 200);
    assert.equal(exported.data.profile.regNumber, 'LTU24001');

    const del = await req('/api/users/me', { method: 'DELETE' }, secondUniStudentToken);
    assert.equal(del.status, 200);
    assert.equal(del.data.deleted, true);

    const afterDel = await req('/api/auth/me', {}, secondUniStudentToken);
    assert.equal(afterDel.status, 401);
  });
});
