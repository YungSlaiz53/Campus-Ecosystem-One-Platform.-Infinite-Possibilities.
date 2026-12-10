import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createCampusApp } from '../server/app';
import type { CampusStore } from '../server/store';

describe('Two-Way Locate a Friend Privacy, Consent & Expiry Lifecycle', () => {
  let server: Server;
  let baseUrl: string;
  let storePath: string;
  let store: CampusStore;

  let aliceToken: string;
  let aliceId: string;
  let bobToken: string;
  let bobId: string;
  let charlieToken: string;
  let charlieId: string;

  before(async () => {
    storePath = path.join(os.tmpdir(), `campus-friend-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    const created = createCampusApp({ storePath, disableRateLimit: true });
    store = created.store;
    await new Promise<void>((resolve) => {
      server = created.app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const reg = async (fullName: string, regNumber: string) => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          regNumber,
          password: 'SecureStudent!2026',
          universityId: 'univ-abu-zaria',
          department: 'Computer Science',
        }),
      });
      return res.json();
    };

    const a = await reg('Alice Bello', 'U24CS2001');
    aliceToken = a.token;
    aliceId = a.user.id;

    const b = await reg('Bob Ibrahim', 'U24CS2002');
    bobToken = b.token;
    bobId = b.user.id;

    const c = await reg('Charlie Musa', 'U24CS2003');
    charlieToken = c.token;
    charlieId = c.user.id;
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

  it('respects allowLocationRequests opt-out and never exposes coordinates or email in peer search', async () => {
    // Charlie disables incoming location requests
    const patch = await req(
      '/api/users/me',
      {
        method: 'PATCH',
        body: JSON.stringify({
          email: 'charlie.private@abu.edu.ng',
          privacySettings: { allowLocationRequests: false },
        }),
      },
      charlieToken
    );
    assert.equal(patch.status, 200);

    const search = await req('/api/friends/search?q=U24CS', {}, aliceToken);
    assert.equal(search.status, 200);
    const ids = search.data.candidates.map((c: any) => c.id);
    assert.ok(ids.includes(bobId));
    assert.equal(ids.includes(aliceId), false);
    assert.equal(ids.includes(charlieId), false);

    for (const candidate of search.data.candidates) {
      assert.equal('email' in candidate, false);
      assert.equal('latitude' in candidate, false);
      assert.equal('longitude' in candidate, false);
    }

    // Direct request to Charlie must fail with 403
    const reqCharlie = await req(
      '/api/friends/requests',
      { method: 'POST', body: JSON.stringify({ targetUserId: charlieId }) },
      aliceToken
    );
    assert.equal(reqCharlie.status, 403);
  });

  it('requires mutual acceptance before starting a session, rounds approximate GPS, and stops cleanly', async () => {
    // Attempting session before mutual acceptance fails
    const premature = await req(
      '/api/location-sessions',
      { method: 'POST', body: JSON.stringify({ friendUserId: bobId, durationOption: '30m' }) },
      aliceToken
    );
    assert.equal(premature.status, 403);

    // Send & accept friend request
    const friendReq = await req(
      '/api/friends/requests',
      { method: 'POST', body: JSON.stringify({ targetUserId: bobId }) },
      aliceToken
    );
    assert.equal(friendReq.status, 201);
    const connId = friendReq.data.connection.id;

    // Requester cannot self-accept
    const selfAccept = await req(
      `/api/friends/requests/${connId}`,
      { method: 'PATCH', body: JSON.stringify({ action: 'accept' }) },
      aliceToken
    );
    assert.equal(selfAccept.status, 403);

    // Bob accepts
    const bobAccept = await req(
      `/api/friends/requests/${connId}`,
      { method: 'PATCH', body: JSON.stringify({ action: 'accept' }) },
      bobToken
    );
    assert.equal(bobAccept.status, 200);
    assert.equal(bobAccept.data.connection.status, 'accepted');

    // Start two-way session
    const sessionRes = await req(
      '/api/location-sessions',
      { method: 'POST', body: JSON.stringify({ friendUserId: bobId, durationOption: '30m' }) },
      aliceToken
    );
    assert.equal(sessionRes.status, 201);
    const sessionId = sessionRes.data.session.id;

    // Alice shares with approximate precision
    const shareAlice = await req(
      `/api/location-sessions/${sessionId}/share`,
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Waiting outside Library',
          building: 'Kashim Ibrahim Library',
          specificArea: 'Main Entrance Steps',
          nearbyLandmark: 'Senate Square',
          directions: 'Facing the main library fountain',
          latitude: 11.151234,
          longitude: 7.654321,
          precision: 'approximate',
        }),
      },
      aliceToken
    );
    assert.equal(shareAlice.status, 200);
    assert.equal(shareAlice.data.sharedLocation.latitude, 11.151);
    assert.equal(shareAlice.data.sharedLocation.longitude, 7.654);

    // Charlie (non-participant) cannot read or share into Alice-Bob session
    const charlieShare = await req(
      `/api/location-sessions/${sessionId}/share`,
      {
        method: 'POST',
        body: JSON.stringify({
          building: 'Senate',
          specificArea: 'Gate',
          nearbyLandmark: 'Fountain',
        }),
      },
      charlieToken
    );
    assert.equal(charlieShare.status, 403);

    // Bob sees Alice's shared spot
    const bobView = await req('/api/location-sessions', {}, bobToken);
    assert.equal(bobView.status, 200);
    assert.equal(bobView.data.sharedLocations.length, 1);
    assert.equal(bobView.data.sharedLocations[0].building, 'Kashim Ibrahim Library');

    // Bob stops sharing -> immediately ends session & purges sharedLocations
    const stopRes = await req(`/api/location-sessions/${sessionId}/stop`, { method: 'POST' }, bobToken);
    assert.equal(stopRes.status, 200);
    assert.equal(stopRes.data.stopped, true);

    const afterStop = await req('/api/location-sessions', {}, aliceToken);
    assert.equal(afterStop.data.sharedLocations.length, 0);
    assert.equal(afterStop.data.sessions[0].status, 'ended');
  });

  it('supports Describe My Location without GPS and purges expired sessions automatically', async () => {
    const descRes = await req(
      '/api/location-descriptions',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Study Bench',
          building: 'Faculty of Engineering',
          specificArea: 'Courtyard North Bench',
          floorOrRoom: 'Ground Floor',
          nearbyLandmark: 'Electrical Lab Noticeboard',
          directions: 'Walk past the main noticeboard toward the shaded bench.',
          durationOption: '15m',
        }),
      },
      aliceToken
    );
    assert.equal(descRes.status, 201);
    assert.equal(descRes.data.description.optionalCoordinates, undefined);

    // Start another active session and simulate past expiry
    const ses2 = await req(
      '/api/location-sessions',
      { method: 'POST', body: JSON.stringify({ friendUserId: bobId, durationOption: '15m' }) },
      aliceToken
    );
    assert.equal(ses2.status, 201);
    const ses2Id = ses2.data.session.id;

    await req(
      `/api/location-sessions/${ses2Id}/share`,
      {
        method: 'POST',
        body: JSON.stringify({
          building: 'Social Sciences',
          specificArea: 'Lobby',
          nearbyLandmark: 'Main Door',
          latitude: 11.1501,
          longitude: 7.6511,
          precision: 'precise',
        }),
      },
      aliceToken
    );

    // Force expiresAt into the past on internal store data to test automatic expiry purge
    const internalData = (store as any).data;
    const targetSes = internalData.locationSessions.find((s: any) => s.id === ses2Id);
    targetSes.expiresAt = new Date(Date.now() - 60_000).toISOString();

    const checkRes = await req('/api/location-sessions', {}, bobToken);
    assert.equal(checkRes.status, 200);
    const refreshedSes = checkRes.data.sessions.find((s: any) => s.id === ses2Id);
    assert.equal(refreshedSes.status, 'expired');
    assert.equal(checkRes.data.sharedLocations.length, 0);
  });
});
