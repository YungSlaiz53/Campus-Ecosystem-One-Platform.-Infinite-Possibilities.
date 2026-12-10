import React, { useEffect, useState } from 'react';
import { HelpCircle, Lock, Send, MessageSquare } from 'lucide-react';
import type { HelpDeskRequest, University, UserProfile } from '../../types';
import { apiFetch, getAuthToken } from '../../services/apiClient';
import { getHelpDeskRequests } from '../../services/db';

interface HelpDeskModuleProps {
  user: UserProfile;
  university?: University | null;
}

export const HelpDeskModule: React.FC<HelpDeskModuleProps> = ({ user, university }) => {
  const [requests, setRequests] = useState<HelpDeskRequest[]>([]);
  const [department, setDepartment] = useState('Student Affairs');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState('');

  const departments = [
    'Student Affairs',
    'Academic Registry / Exams',
    'ICT & Student Portal Support',
    'Bursary & Financial Aid',
    'Faculty Advising & Mentorship',
    'Campus Security & Welfare',
  ];

  const load = async () => {
    const list = await getHelpDeskRequests(user.id);
    setRequests(list);
  };

  useEffect(() => {
    load();
  }, [user.id, university?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !details.trim() || !getAuthToken()) return;
    try {
      await apiFetch('/api/helpdesk', {
        method: 'POST',
        body: JSON.stringify({
          department,
          subject: subject.trim(),
          details: details.trim(),
          isPrivate: true,
        }),
      });
      setSubject('');
      setDetails('');
      setStatusMsg('Private support inquiry submitted to department.');
      setTimeout(() => setStatusMsg(''), 3000);
      await load();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to submit inquiry.');
    }
  };

  const handleReply = async (id: string) => {
    const text = (replyText[id] || '').trim();
    if (!text || !getAuthToken()) return;
    await apiFetch(`/api/helpdesk/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    setReplyText((prev) => ({ ...prev, [id]: '' }));
    await load();
  };

  return (
    <div id="helpdesk-module" className="p-6 md:p-8 max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-black text-white flex items-center gap-2.5">
          <HelpCircle className="w-6 h-6 text-[#F5C518]" />
          Private Campus Help Desk & Mentorship
        </h2>
        <p className="text-xs text-[#9CA3AF] mt-1 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          Confidential inquiries routed directly to {university?.abbreviation || 'Campus'} departments — visible only to you and authorized staff.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
          {statusMsg}
        </div>
      )}

      {!getAuthToken() ? (
        <div className="p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] text-xs text-[#9CA3AF]">
          Sign in online to submit or view private Help Desk threads.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSubmit} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-white">New Private Request</h3>
            <div>
              <label className="text-[#9CA3AF] font-semibold">Route to Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[#9CA3AF] font-semibold">Subject *</label>
              <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Brief summary of your inquiry" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
            </div>
            <div>
              <label className="text-[#9CA3AF] font-semibold">Details *</label>
              <textarea required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Explain what assistance or mentorship you need..." className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <Send className="w-3.5 h-3.5" /> Submit Confidentially
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#F5C518]" />
              My Support Threads ({requests.length})
            </h3>
            {requests.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#141821] border border-[#2A2E35] text-center text-xs text-[#9CA3AF]">
                No Help Desk inquiries submitted yet.
              </div>
            ) : (
              requests.map((req) => (
                <div key={req.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-[#F5C518]">{req.department}</span>
                      <h4 className="text-sm font-bold text-white">{req.subject}</h4>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      req.status === 'Resolved'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : req.status === 'In Progress'
                        ? 'bg-blue-500/15 text-blue-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#D1D5DB]">{req.details}</p>

                  {req.responses.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#2A2E35]">
                      {req.responses.map((r) => (
                        <div key={r.id} className="p-2.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs">
                          <div className="flex items-center justify-between text-[10px] text-[#9CA3AF] mb-1">
                            <span className="font-bold text-[#F5C518]">{r.author} ({r.role})</span>
                            <span>{new Date(r.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="text-[#D1D5DB]">{r.text}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <input
                      value={replyText[req.id] || ''}
                      onChange={(e) => setReplyText((prev) => ({ ...prev, [req.id]: e.target.value }))}
                      placeholder="Add a follow-up message..."
                      className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(req.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
