import fs from 'fs';
import path from 'path';
import type {
  University,
  CampusLocation,
  KnowledgeDocument,
  Announcement,
  CampusEvent,
  ComplaintTicket,
  MarketplaceListing,
  HelpDeskRequest,
  FriendConnection,
  LocationSharingSession,
  SharedLocation,
  LocationDescription,
  NotificationItem,
  SystemLog
} from '../src/types';
import type { StoredUserRecord } from './auth';
import {
  DEFAULT_UNIVERSITIES,
  CAMPUS_BUILDINGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_EVENTS,
  INITIAL_COMPLAINTS,
  INITIAL_MARKETPLACE
} from '../src/data/mockData';
import { INITIAL_ABU_KNOWLEDGE, ABU_UNIVERSITY_ID } from '../src/data/abuKnowledgeData';

export interface CampusStoreData {
  version: number;
  adminClaimed: boolean;
  users: StoredUserRecord[];
  universities: University[];
  campusLocations: CampusLocation[];
  knowledgeBase: KnowledgeDocument[];
  announcements: Announcement[];
  events: CampusEvent[];
  complaints: ComplaintTicket[];
  marketplace: MarketplaceListing[];
  helpDesk: HelpDeskRequest[];
  friendConnections: FriendConnection[];
  locationSessions: LocationSharingSession[];
  sharedLocations: SharedLocation[];
  locationDescriptions: LocationDescription[];
  notifications: NotificationItem[];
  systemLogs: SystemLog[];
}

function createInitialCampusLocations(): CampusLocation[] {
  return CAMPUS_BUILDINGS.map((b) => ({
    ...b,
    universityId: b.universityId || ABU_UNIVERSITY_ID,
    latitude: b.latitude ?? b.coordinates[0],
    longitude: b.longitude ?? b.coordinates[1],
  }));
}

function createDefaultStoreData(): CampusStoreData {
  return {
    version: 1,
    adminClaimed: false,
    users: [],
    universities: [...DEFAULT_UNIVERSITIES],
    campusLocations: createInitialCampusLocations(),
    knowledgeBase: [...INITIAL_ABU_KNOWLEDGE],
    announcements: [...INITIAL_ANNOUNCEMENTS],
    events: [...INITIAL_EVENTS],
    complaints: [...INITIAL_COMPLAINTS],
    marketplace: [...INITIAL_MARKETPLACE],
    helpDesk: [],
    friendConnections: [],
    locationSessions: [],
    sharedLocations: [],
    locationDescriptions: [],
    notifications: [],
    systemLogs: [
      {
        id: 'log-bootstrap-1',
        universityId: ABU_UNIVERSITY_ID,
        timestamp: new Date().toISOString(),
        action: 'PLATFORM_INITIALIZED',
        details: 'Universal Campus Ecosystem initialized with ABU Zaria pilot configuration. First-run admin claim ready.',
      },
    ],
  };
}

export class CampusStore {
  private filePath: string;
  private data: CampusStoreData;

  constructor(filePath?: string) {
    this.filePath = filePath || path.join(process.cwd(), '.data', 'campus-store.json');
    this.data = this.load();
  }

  private load(): CampusStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<CampusStoreData>;
        const defaults = createDefaultStoreData();
        return {
          ...defaults,
          ...parsed,
          adminClaimed: Boolean(
            parsed.adminClaimed ||
              (Array.isArray(parsed.users) && parsed.users.some((u) => u.role === 'admin'))
          ),
        };
      }
    } catch (err) {
      console.error('Failed to read campus store, initializing defaults:', err);
    }
    const fresh = createDefaultStoreData();
    this.saveData(fresh);
    return fresh;
  }

  private saveData(next: CampusStoreData) {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  public getData(): CampusStoreData {
    this.expireStaleLocationSessions();
    return this.data;
  }

  public save() {
    this.saveData(this.data);
  }

  public addLog(action: string, details: string, universityId?: string, userRegNumber?: string) {
    this.data.systemLogs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      universityId,
      timestamp: new Date().toISOString(),
      action,
      details,
      userRegNumber,
    });
    if (this.data.systemLogs.length > 500) {
      this.data.systemLogs = this.data.systemLogs.slice(0, 500);
    }
  }

  public pushNotification(item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>) {
    const targetUser = this.data.users.find((u) => u.id === item.userId);
    if (targetUser?.notificationPrefs) {
      const p = targetUser.notificationPrefs;
      if (item.type === 'friend_request' && !p.friendRequests) return;
      if ((item.type === 'location_request' || item.type === 'location_expired') && !p.locationSharing) return;
      if (item.type === 'announcement' && !p.announcements) return;
      if (item.type === 'event' && !p.events) return;
      if (item.type === 'helpdesk' && !p.helpDesk) return;
      if ((item.type === 'academic_reminder' || item.type === 'study_reminder') && !p.academicReminders) return;
    }

    this.data.notifications.unshift({
      ...item,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Automatically expires timed location-sharing sessions and removes expired shared location payloads
   * so no expired GPS coordinates continue to be stored or exposed.
   */
  public expireStaleLocationSessions(): boolean {
    const nowMs = Date.now();
    let changed = false;

    for (const session of this.data.locationSessions) {
      if (
        session.status === 'active' &&
        session.expiresAt &&
        new Date(session.expiresAt).getTime() <= nowMs
      ) {
        session.status = 'expired';
        session.endedAt = new Date().toISOString();
        changed = true;

        // Purge shared locations belonging to expired session
        this.data.sharedLocations = this.data.sharedLocations.filter(
          (loc) => loc.sessionId !== session.id
        );

        for (const uid of session.participantIds) {
          this.pushNotification({
            universityId: session.universityId,
            userId: uid,
            type: 'location_expired',
            title: 'Location Sharing Expired',
            message: 'Your time-limited campus location sharing session has automatically ended.',
            actionModule: 'navigator',
          });
        }
      }
    }

    // Purge any expired standalone location descriptions
    const beforeDesc = this.data.locationDescriptions.length;
    this.data.locationDescriptions = this.data.locationDescriptions.filter(
      (d) => !d.expiresAt || new Date(d.expiresAt).getTime() > nowMs
    );
    if (this.data.locationDescriptions.length !== beforeDesc) {
      changed = true;
    }

    // Purge any orphan shared locations
    const activeIds = new Set(
      this.data.locationSessions.filter((s) => s.status === 'active').map((s) => s.id)
    );
    const beforeShared = this.data.sharedLocations.length;
    this.data.sharedLocations = this.data.sharedLocations.filter((loc) => activeIds.has(loc.sessionId));
    if (this.data.sharedLocations.length !== beforeShared) {
      changed = true;
    }

    if (changed) {
      this.save();
    }
    return changed;
  }
}
