import React, { useEffect, useState } from 'react';
import {
  Bell,
  X,
  CheckCheck,
  SlidersHorizontal,
  MapPin,
  Megaphone,
  Calendar,
  HelpCircle,
  BookOpen,
  UserPlus,
} from 'lucide-react';
import type { ModuleId, NotificationItem, NotificationPreferences, UserProfile } from '../types';
import { apiFetch, getAuthToken } from '../services/apiClient';
import { getUserNotifications, updateUserProfile } from '../services/db';

interface NotificationCentreProps {
  user: UserProfile;
  onUserUpdate: (updated: UserProfile) => void;
  onNavigate: (module: ModuleId) => void;
}

const DEFAULT_PREFS: NotificationPreferences = {
  friendRequests: true,
  locationSharing: true,
  announcements: true,
  events: true,
  helpDesk: true,
  academicReminders: true,
};

export const NotificationCentre: React.FC<NotificationCentreProps> = ({
  user,
  onUserUpdate,
  onNavigate,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const prefs: NotificationPreferences = {
    ...DEFAULT_PREFS,
    ...(user.notificationPrefs || {}),
  };

  const loadNotifications = async () => {
    try {
      const list = await getUserNotifications(user.id);
      setNotifications(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => clearInterval(timer);
  }, [user.id]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkRead = async (item: NotificationItem) => {
    setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    if (getAuthToken()) {
      apiFetch(`/api/notifications/${encodeURIComponent(item.id)}/read`, { method: 'PATCH' }).catch(() => {});
    }
    if (item.actionModule) {
      onNavigate(item.actionModule);
      setIsOpen(false);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (getAuthToken()) {
      apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
    }
  };

  const togglePref = async (key: keyof NotificationPreferences) => {
    const nextPrefs: NotificationPreferences = { ...prefs, [key]: !prefs[key] };
    const updated = await updateUserProfile({ ...user, notificationPrefs: nextPrefs });
    onUserUpdate(updated);
  };

  const getTypeIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'friend_request':
        return <UserPlus className="w-4 h-4 text-[#F5C518]" />;
      case 'location_request':
      case 'location_expired':
        return <MapPin className="w-4 h-4 text-emerald-400" />;
      case 'announcement':
        return <Megaphone className="w-4 h-4 text-blue-400" />;
      case 'event':
        return <Calendar className="w-4 h-4 text-purple-400" />;
      case 'helpdesk':
        return <HelpCircle className="w-4 h-4 text-amber-400" />;
      default:
        return <BookOpen className="w-4 h-4 text-[#F5C518]" />;
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setIsOpen((v) => !v);
          loadNotifications();
        }}
        className="relative p-2 rounded-lg bg-[#141821] hover:bg-[#1E2330] border border-[#2A2E35] text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
        title="Notifications Centre"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F5C518] text-[#0B0D11] text-[10px] font-black flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex justify-end sm:p-4" onClick={() => setIsOpen(false)}>
          <div
            className="w-full sm:w-[400px] max-h-[85vh] bg-[#141821] border border-[#2A2E35] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#2A2E35] flex items-center justify-between bg-[#0B0D11]">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#F5C518]" />
                  Notifications Centre
                </h3>
                <p className="text-[11px] text-[#9CA3AF]">
                  {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPrefs((p) => !p)}
                  className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                    showPrefs
                      ? 'bg-[#F5C518]/15 border-[#F5C518]/40 text-[#F5C518]'
                      : 'border-[#2A2E35] text-[#9CA3AF] hover:text-white'
                  }`}
                  title="Notification Preferences"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="p-1.5 rounded-lg border border-[#2A2E35] text-[#9CA3AF] hover:text-white cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showPrefs ? (
              <div className="p-4 space-y-2.5 overflow-y-auto">
                <p className="text-xs font-bold uppercase tracking-wider text-[#F5C518] mb-2">
                  Alert Preferences
                </p>
                {(
                  [
                    ['friendRequests', 'Friend Requests'],
                    ['locationSharing', 'Two-Way Location Sharing & Expiry'],
                    ['announcements', 'Official & Campus Announcements'],
                    ['events', 'Campus Events & Calendar'],
                    ['helpDesk', 'Private Help Desk Replies'],
                    ['academicReminders', 'Study & Academic Deadlines'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] cursor-pointer"
                  >
                    <span className="text-xs text-[#D1D5DB]">{label}</span>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      onChange={() => togglePref(key)}
                      className="accent-[#F5C518] w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {notifications.length === 0 ? (
                  <div className="py-12 text-center text-[#9CA3AF] text-xs">
                    No notifications yet. Friend requests, location updates, official notices, and help desk replies appear here.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => handleMarkRead(n)}
                      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        n.read
                          ? 'bg-[#0B0D11]/60 border-[#2A2E35] opacity-75'
                          : 'bg-[#0B0D11] border-[#F5C518]/35'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 shrink-0">{getTypeIcon(n.type)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-white truncate">{n.title}</p>
                            {!n.read && <span className="w-2 h-2 rounded-full bg-[#F5C518] shrink-0" />}
                          </div>
                          <p className="text-[11px] text-[#9CA3AF] mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-[#6B7280] mt-1">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
