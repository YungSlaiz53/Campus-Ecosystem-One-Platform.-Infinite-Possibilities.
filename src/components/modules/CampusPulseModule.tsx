import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Plus,
  ThumbsUp,
  CheckCircle2,
  Clock,
  Search,
  Building2,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Camera,
  Upload,
  Bell,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import type {
  Announcement,
  AnnouncementCategory,
  CampusLocation,
  ComplaintTicket,
  ComplaintUrgency,
  TicketStatus,
  University,
  UserProfile,
} from '../../types';
import {
  getAllComplaints,
  saveComplaintTicket,
  updateComplaintStatus,
  toggleUpvoteComplaint,
  recordUserActivity,
  getAnnouncements,
  saveAnnouncement,
  getCampusLocations,
} from '../../services/db';
import { analyzeComplaint, summarizeAnnouncement } from '../../services/aiService';

interface CampusPulseModuleProps {
  user?: UserProfile;
  university?: University | null;
  onUserUpdate?: (u: UserProfile) => void;
}

const FEED_CATEGORIES: Array<'All' | AnnouncementCategory> = [
  'All',
  'Official',
  'Academic',
  'Exam',
  'Scholarship',
  'Internship',
  'Verified Alert',
  'Student Community',
];

export const CampusPulseModule: React.FC<CampusPulseModuleProps> = ({
  user,
  university,
  onUserUpdate,
}) => {
  const [pulseTab, setPulseTab] = useState<'feed' | 'tickets'>('feed');

  // Announcements / Feed state
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [feedCategory, setFeedCategory] = useState<'All' | AnnouncementCategory>('All');
  const [feedSearch, setFeedSearch] = useState('');
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postCategory, setPostCategory] = useState<AnnouncementCategory>(
    user?.role === 'admin' ? 'Official' : 'Student Community'
  );
  const [postType, setPostType] = useState<'info' | 'warning' | 'urgent'>('info');
  const [feedError, setFeedError] = useState('');
  const [aiSummaries, setAiSummaries] = useState<Record<string, { summary: string; source: string }>>({});
  const [summarizingId, setSummarizingId] = useState<string | null>(null);

  // Facility Tickets state
  const [complaints, setComplaints] = useState<ComplaintTicket[]>([]);
  const [buildings, setBuildings] = useState<CampusLocation[]>([]);
  const [isFiling, setIsFiling] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState('');
  const [imageEvidence, setImageEvidence] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const activeUniId = university?.id || user?.universityId;
  const isStaffResponder = user?.role === 'admin' || user?.role === 'maintenance';

  useEffect(() => {
    loadPulseData();
  }, [activeUniId]);

  const loadPulseData = async () => {
    const [annList, tktList, locList] = await Promise.all([
      getAnnouncements(),
      getAllComplaints(),
      getCampusLocations(activeUniId),
    ]);
    setAnnouncements(annList);
    setComplaints(tktList);
    setBuildings(locList);
    if (locList.length > 0 && !selectedBuilding) {
      setSelectedBuilding(locList[0].id);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedError('');
    if (!postTitle.trim() || !postContent.trim()) {
      setFeedError('Please enter a title and message body.');
      return;
    }

    const isOfficialPost = user?.role === 'admin' && ['Official', 'Exam', 'Verified Alert'].includes(postCategory);

    try {
      await saveAnnouncement({
        id: `ann-${Date.now()}`,
        universityId: activeUniId,
        title: postTitle.trim(),
        content: postContent.trim(),
        type: postType,
        category: postCategory,
        isOfficial: isOfficialPost,
        createdAt: new Date().toISOString(),
        author: user?.name || 'Campus Member',
        authorRole: user?.role || 'student',
      });
      setPostTitle('');
      setPostContent('');
      setShowPostModal(false);
      await loadPulseData();
    } catch (err: any) {
      setFeedError(err?.message || 'Unable to publish update.');
    }
  };

  const handleSummarize = async (ann: Announcement) => {
    setSummarizingId(ann.id);
    try {
      const res = await summarizeAnnouncement(ann.title, ann.content);
      setAiSummaries((prev) => ({ ...prev, [ann.id]: res }));
    } finally {
      setSummarizingId(null);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) setImageEvidence(event.target.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleFileComplaint = async () => {
    setFormError(null);
    if (!title.trim() || !description.trim()) {
      setFormError('Please fill in the title and description.');
      return;
    }
    if (!imageEvidence) {
      setFormError('Photo evidence / proof is COMPULSORY for submitting a Campus Pulse ticket.');
      return;
    }
    if (user && user.points < 100) {
      setFormError(
        `Insufficient Points! Submitting a ticket costs 100 PTS. You currently have ${user.points} PTS. Complete quizzes in Learn to Earn to earn non-withdrawable campus points.`
      );
      return;
    }

    setIsAnalyzingAi(true);
    try {
      const bld = buildings.find((b) => b.id === selectedBuilding);
      const locName = location || bld?.name || 'Campus Grounds';
      const aiAnalysis = await analyzeComplaint(title, description, locName);

      const ticket: ComplaintTicket = {
        id: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
        universityId: activeUniId,
        title,
        description,
        category: aiAnalysis.category,
        urgency: aiAnalysis.urgency,
        location: locName,
        buildingId: selectedBuilding,
        imageEvidence,
        reportedBy: user ? `${user.name} (${user.regNumber})` : 'Campus Student',
        reportedByUserId: user?.id,
        reportedAt: new Date().toISOString(),
        status: 'Submitted',
        aiSuggestedDepartment: aiAnalysis.suggestedDepartment,
        aiEstimatedTurnaround: aiAnalysis.estimatedTurnaround,
        aiActionPlan: aiAnalysis.actionPlan,
        upvotes: 1,
        hasUpvoted: true,
      };

      await saveComplaintTicket(ticket);
      if (user && onUserUpdate) {
        const updated = await recordUserActivity(
          user.id,
          'Submitted Campus Pulse Ticket',
          `Filed ticket #${ticket.id} (-100 PTS used for submission cost)`,
          {
            complaintsFiled: (user.complaintsFiled || 0) + 1,
            complaintsPending: (user.complaintsPending || 0) + 1,
          },
          -100,
          10
        );
        if (updated) onUserUpdate(updated);
      }

      await loadPulseData();
      setIsFiling(false);
      setTitle('');
      setDescription('');
      setLocation('');
      setImageEvidence(null);
      setFormError(null);
    } catch (err) {
      console.error('Failed to submit complaint:', err);
      setFormError('Unable to submit complaint right now.');
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleUpvote = async (id: string) => {
    await toggleUpvoteComplaint(id);
    await loadPulseData();
  };

  const handleStatusChange = async (id: string, newStatus: TicketStatus) => {
    if (!isStaffResponder) return;
    await updateComplaintStatus(id, newStatus, `Status updated to ${newStatus} by ${user?.name || 'Campus Admin'}.`);
    await loadPulseData();
  };

  const getUrgencyBadge = (urgency: ComplaintUrgency) => {
    switch (urgency) {
      case 'Critical':
        return 'bg-red-500/20 text-red-400 border-red-500/40';
      case 'High':
        return 'bg-orange-500/20 text-orange-400 border-orange-500/40';
      case 'Medium':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
      case 'Low':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    }
  };

  const getStatusBadge = (status: TicketStatus) => {
    switch (status) {
      case 'Submitted':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'Under Review':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      case 'Technician Dispatched':
        return 'bg-[#F5C518]/20 text-[#F5C518] border-[#F5C518]/40';
      case 'Resolved':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    }
  };

  const filteredAnnouncements = announcements.filter((a) => {
    const cat = a.category || (a.isOfficial ? 'Official' : 'Student Community');
    const matchesCat = feedCategory === 'All' || cat === feedCategory || (feedCategory === 'Official' && a.isOfficial);
    const q = feedSearch.toLowerCase();
    const matchesSearch =
      !q || a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q) || a.author.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const filteredTickets = complaints.filter((t) => {
    const matchesCat = categoryFilter === 'All' || t.category === categoryFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      t.title.toLowerCase().includes(q) || t.location.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div id="campus-pulse-module" className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto text-white">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-extrabold text-white">
                {university?.abbreviation || 'Campus'} Pulse — Announcements & Facilities
              </h2>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-bold">
                Verified vs Community
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              Official university notices, student community updates, AI summaries, and photo-verified facility issue reporting.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-2 rounded-xl bg-[#F5C518]/10 border border-[#F5C518]/30 text-[#F5C518] text-xs font-mono font-bold">
            Redeemable Tickets: {Math.floor((user?.points || 0) / 100)} ({user?.points || 0} PTS)
          </div>

          {pulseTab === 'feed' ? (
            <button
              onClick={() => setShowPostModal(!showPostModal)}
              className="px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{user?.role === 'admin' ? 'Publish Official / Notice' : 'Post Community Update'}</span>
            </button>
          ) : (
            <button
              onClick={() => setIsFiling(!isFiling)}
              className="px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>File Issue Ticket (-100 PTS)</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="flex items-center gap-2 bg-[#0B0D11] p-1.5 rounded-xl border border-[#2A2E35] w-fit">
        <button
          onClick={() => setPulseTab('feed')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            pulseTab === 'feed' ? 'bg-[#141821] text-[#F5C518] border border-[#F5C518]/40' : 'text-[#9CA3AF]'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          Announcements & Campus Feed ({announcements.length})
        </button>
        <button
          onClick={() => setPulseTab('tickets')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            pulseTab === 'tickets' ? 'bg-[#141821] text-[#F5C518] border border-[#F5C518]/40' : 'text-[#9CA3AF]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          Facility Issue Tickets ({complaints.length})
        </button>
      </div>

      {/* FEED TAB */}
      {pulseTab === 'feed' && (
        <div className="space-y-4">
          {showPostModal && (
            <form onSubmit={handlePublishAnnouncement} className="p-5 rounded-2xl bg-[#141821] border border-[#F5C518]/40 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  {user?.role === 'admin' ? 'Publish Official University Notice' : 'Post Student Community Update'}
                </h3>
                <button type="button" onClick={() => setShowPostModal(false)} className="text-[#9CA3AF] hover:text-white">
                  Cancel
                </button>
              </div>
              {user?.role !== 'admin' && (
                <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300">
                  Community posts appear with a <strong>Student Community</strong> badge. Only verified university administrators can publish Official Notices, Exam Alerts, or Verified Alerts.
                </div>
              )}
              {feedError && <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300">{feedError}</div>}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Announcement title"
                  className="md:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as AnnouncementCategory)}
                  className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                >
                  {user?.role === 'admin' && (
                    <>
                      <option value="Official">Official</option>
                      <option value="Exam">Exam</option>
                      <option value="Verified Alert">Verified Alert</option>
                    </>
                  )}
                  <option value="Student Community">Student Community</option>
                  <option value="Academic">Academic</option>
                  <option value="Scholarship">Scholarship</option>
                  <option value="Internship">Internship</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Share clear details, deadlines, or meeting location..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white"
              />
              <div className="flex items-center justify-between">
                <select
                  value={postType}
                  onChange={(e) => setPostType(e.target.value as any)}
                  className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-1.5 text-white"
                >
                  <option value="info">Standard Notice</option>
                  <option value="warning">Important Reminder</option>
                  <option value="urgent">Urgent Alert</option>
                </select>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold">
                  Publish Update
                </button>
              </div>
            </form>
          )}

          {/* Feed Filter + Search */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-[#141821] p-3 rounded-2xl border border-[#2A2E35]">
            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
              {FEED_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFeedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                    feedCategory === cat
                      ? 'bg-[#F5C518] text-[#0B0D11] font-bold'
                      : 'bg-[#0B0D11] text-[#9CA3AF] hover:text-white border border-[#2A2E35]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-2.5" />
              <input
                type="text"
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
                placeholder="Search announcement history..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredAnnouncements.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-[#141821] border border-[#2A2E35] text-xs text-[#9CA3AF]">
                No announcements match this filter yet.
              </div>
            ) : (
              filteredAnnouncements.map((ann) => (
                <div key={ann.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {ann.isOfficial ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Official Announcement
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px] font-bold flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" /> Student Community
                        </span>
                      )}
                      {ann.category && (
                        <span className="px-2 py-0.5 rounded bg-[#0B0D11] border border-[#2A2E35] text-[10px] text-[#F5C518]">
                          {ann.category}
                        </span>
                      )}
                      {ann.isDemoSeed && (
                        <span className="px-2 py-0.5 rounded bg-[#0B0D11] border border-[#2A2E35] text-[10px] text-[#9CA3AF]">
                          Pilot Sample
                        </span>
                      )}
                      <span className="text-[11px] text-[#9CA3AF]">
                        By {ann.author} • {new Date(ann.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <button
                      onClick={() => handleSummarize(ann)}
                      disabled={summarizingId === ann.id}
                      className="px-3 py-1 rounded-lg bg-[#0B0D11] border border-[#2A2E35] hover:border-[#F5C518]/40 text-[11px] text-[#F5C518] font-semibold flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      {summarizingId === ann.id ? 'Summarizing...' : 'AI Summary'}
                    </button>
                  </div>

                  <h3 className="text-sm font-bold text-white">{ann.title}</h3>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed whitespace-pre-wrap">{ann.content}</p>

                  {aiSummaries[ann.id] && (
                    <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#F5C518]/30 text-xs space-y-1">
                      <div className="text-[10px] font-bold text-[#F5C518] flex items-center justify-between">
                        <span>Summary</span>
                        <span>{aiSummaries[ann.id].source}</span>
                      </div>
                      <p className="text-gray-200 whitespace-pre-wrap">{aiSummaries[ann.id].summary}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TICKETS TAB */}
      {pulseTab === 'tickets' && (
        <div className="space-y-4">
          {isFiling && (
            <div className="p-5 rounded-2xl bg-[#141821] border border-[#F5C518]/40 space-y-4">
              <div className="flex items-center justify-between border-b border-[#2A2E35] pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#F5C518]" />
                  File Infrastructure & Facility Complaint
                </h3>
                <button onClick={() => setIsFiling(false)} className="text-xs text-[#9CA3AF] hover:text-white">
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-[#9CA3AF] mb-1 font-semibold">Issue Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Water leak under sink in Block C, Rm 204"
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#9CA3AF] mb-1 font-semibold">Campus Building</label>
                  <select
                    value={selectedBuilding}
                    onChange={(e) => setSelectedBuilding(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-[#9CA3AF] mb-1 font-semibold">Detailed Location (Room/Floor/Spot)</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. 2nd Floor East Restroom or Lecture Hall B"
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="text-xs">
                <label className="block text-[#9CA3AF] mb-1 font-semibold">Detailed Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Describe the issue and whether it poses a safety or electrical hazard..."
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white text-xs"
                />
              </div>

              <div className="text-xs space-y-1.5">
                <label className="block text-[#F5C518] font-bold flex items-center gap-1.5">
                  <Camera className="w-4 h-4" />
                  Upload Image Evidence / Photo Proof <span className="text-red-400 font-extrabold">* (Compulsory)</span>
                </label>

                <div className="p-4 rounded-xl bg-[#0B0D11] border-2 border-dashed border-[#2A2E35] hover:border-[#F5C518]/50 relative flex flex-col items-center justify-center min-h-[120px]">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  {imageEvidence ? (
                    <div className="flex flex-col items-center gap-2">
                      <img src={imageEvidence} alt="Evidence Preview" className="w-32 h-24 object-cover rounded-lg border border-[#2A2E35]" />
                      <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Photo Evidence Attached
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-center">
                      <Upload className="w-6 h-6 text-[#9CA3AF]" />
                      <span className="text-xs font-semibold text-white">Click or Snap Photo Proof</span>
                      <span className="text-[10px] text-red-400">Photo evidence is required to file a ticket</span>
                    </div>
                  )}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#2A2E35]">
                <div className="text-xs font-bold text-[#F5C518]">
                  Cost: 100 Non-Withdrawable PTS (You have {user?.points || 0} PTS)
                </div>

                <button
                  onClick={handleFileComplaint}
                  disabled={isAnalyzingAi || !title || !description || !imageEvidence}
                  className="px-5 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {isAnalyzingAi ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Categorizing & Dispatching...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Submit Ticket (-100 PTS)
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Ticket Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#141821] p-3 rounded-2xl border border-[#2A2E35]">
            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
              {['All', 'Facilities', 'IT & Tech', 'Hostel Admin', 'Sanitation', 'Security'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[#F5C518] text-[#0B0D11] font-bold'
                      : 'bg-[#0B0D11] text-[#9CA3AF] hover:text-white border border-[#2A2E35]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tickets..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-4">
            {filteredTickets.map((ticket) => (
              <div key={ticket.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2A2E35] pb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-xs text-[#F5C518]">{ticket.id}</span>
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold uppercase ${getUrgencyBadge(ticket.urgency)}`}>
                      {ticket.urgency} Urgency
                    </span>
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold ${getStatusBadge(ticket.status)}`}>
                      {ticket.status}
                    </span>
                    <span className="text-[10px] bg-[#2A2E35] text-[#9CA3AF] px-2 py-0.5 rounded">{ticket.category}</span>
                    {ticket.isDemoSeed && (
                      <span className="text-[10px] bg-[#0B0D11] border border-[#2A2E35] text-[#9CA3AF] px-2 py-0.5 rounded">
                        Pilot Sample
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5" />
                    {ticket.reportedAt}
                  </div>
                </div>

                <div className="flex flex-col md:flex-row items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-white">{ticket.title}</h3>
                    <p className="text-xs text-[#9CA3AF] mt-1.5 leading-relaxed">{ticket.description}</p>
                    <div className="text-xs text-[#F5C518] mt-2 font-semibold flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      {ticket.location}
                    </div>
                  </div>
                  {ticket.imageEvidence && (
                    <img
                      src={ticket.imageEvidence}
                      alt="Ticket Evidence"
                      className="w-32 h-24 object-cover rounded-xl border border-[#2A2E35] bg-[#0B0D11]"
                    />
                  )}
                </div>

                {ticket.aiSuggestedDepartment && (
                  <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F5C518]">Assigned Unit: {ticket.aiSuggestedDepartment}</span>
                      <span className="text-[11px] text-emerald-400 font-mono">Est: {ticket.aiEstimatedTurnaround}</span>
                    </div>
                    {ticket.adminNotes && (
                      <div className="pt-1 text-[11px] text-amber-300">
                        <span className="font-bold">Staff Update:</span> {ticket.adminNotes}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => handleUpvote(ticket.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                      ticket.hasUpvoted
                        ? 'bg-[#F5C518]/20 text-[#F5C518] border border-[#F5C518]/40'
                        : 'bg-[#0B0D11] text-[#9CA3AF] border border-[#2A2E35]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>{ticket.upvotes} Upvotes</span>
                  </button>

                  {isStaffResponder && (
                    <select
                      value={ticket.status}
                      onChange={(e) => handleStatusChange(ticket.id, e.target.value as TicketStatus)}
                      className="bg-[#0B0D11] border border-[#2A2E35] text-xs text-white rounded-xl px-2.5 py-1"
                    >
                      <option value="Submitted">Submitted</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Technician Dispatched">Technician Dispatched</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
