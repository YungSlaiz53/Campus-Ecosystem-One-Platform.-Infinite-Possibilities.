import React from 'react';
import {
  Flame,
  Award,
  GraduationCap,
  AlertTriangle,
  Map,
  Compass,
  Sparkles,
  TrendingUp,
  ArrowRight,
  Bot,
  CheckCircle2,
  Calendar,
  ShoppingBag,
  HelpCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { UserProfile, AiConfig, ModuleId, University } from '../types';

interface DashboardProps {
  user: UserProfile;
  university?: University | null;
  aiConfig: AiConfig;
  onSelectModule: (module: ModuleId) => void;
  onOpenAiStatus: () => void;
  onOpenRewards: () => void;
}

const SUBJECT_CATEGORIES = [
  { name: 'Sciences', color: '#3B82F6' },
  { name: 'Engineering', color: '#F5C518' },
  { name: 'Commercial', color: '#10B981' },
  { name: 'Law', color: '#8B5CF6' },
  { name: 'Medicine', color: '#EC4899' },
  { name: 'Arts', color: '#F97316' },
];

export const Dashboard: React.FC<DashboardProps> = ({
  user,
  university,
  aiConfig,
  onSelectModule,
  onOpenAiStatus,
  onOpenRewards,
}) => {
  const quizzesCount = user.quizzesCompleted || 0;
  const realAccuracy = user.quizAccuracy || 0;

  const weeklyPerformance = React.useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (quizzesCount === 0) {
      return days.map((day) => ({ day, quizScore: 0, studyMins: 0 }));
    }
    return days.map((day, idx) => {
      if (idx < Math.min(7, quizzesCount)) {
        return {
          day,
          quizScore: realAccuracy,
          studyMins: 25 + idx * 10,
        };
      }
      return { day, quizScore: 0, studyMins: 0 };
    });
  }, [quizzesCount, realAccuracy]);

  const subjectMasteryData = React.useMemo(() => {
    if (quizzesCount === 0 && (user.totalUploads || 0) === 0) {
      return SUBJECT_CATEGORIES.map((s) => ({ ...s, value: 0 }));
    }
    const base = Math.max(10, Math.round(realAccuracy / 6));
    return SUBJECT_CATEGORIES.map((s, idx) => ({
      ...s,
      value: Math.min(100, base + ((quizzesCount + idx) % 4) * 5),
    }));
  }, [quizzesCount, user.totalUploads, realAccuracy]);

  const hasPieData = subjectMasteryData.some((s) => s.value > 0);
  const ticketCapacity = Math.floor((user.points || 0) / 100);

  return (
    <div id="dashboard-view" className="p-6 md:p-10 space-y-8 max-w-7xl mx-auto">
      {/* Hero Banner */}
      <div className="p-8 md:p-10 rounded-[24px] bg-gradient-to-br from-[#141821] to-[#0B0D11] border border-[#2A2E35] relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#F5C518]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-[#F5C518]/10 text-[#F5C518] text-[10px] font-bold uppercase rounded-full border border-[#F5C518]/20 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {university?.name || 'Universal AI Campus Companion'}
              </span>
              <span className="text-xs text-[#9CA3AF] font-mono">
                {user.department || user.major} • {user.year}
              </span>
            </div>

            <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
              Welcome back, <span className="text-[#F5C518]">{user.name}</span>
            </h1>
            <p className="text-xs md:text-sm text-[#9CA3AF] max-w-xl leading-relaxed">
              Your privacy-first offline AI campus engine. Practice lecture quizzes to earn reward points, navigate campus & locate friends safely, track campus updates, and plan your academics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectModule('lte')}
              className="bg-[#F5C518] text-[#0B0D11] px-6 py-3 rounded-xl font-bold text-sm hover:scale-105 transition-transform flex items-center gap-2 shadow-lg shadow-[#F5C518]/20 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Start Study Session</span>
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAiStatus}
                className="px-5 py-3 rounded-xl bg-[#2A2E35] hover:bg-[#343A42] text-[#F5C518] font-bold text-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                <span>AI Engine ({aiConfig.status})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Key Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div
          onClick={onOpenRewards}
          className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-[#F5C518]/50 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-[#9CA3AF]">Reward Points</span>
            <div className="p-2.5 rounded-xl bg-[#F5C518]/10 text-[#F5C518] group-hover:scale-110 transition-transform">
              <Award className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {user.points.toLocaleString()} <span className="text-sm font-bold text-[#F5C518]">PTS</span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] mt-1.5">
            {ticketCapacity} Campus Pulse ticket credit{ticketCapacity === 1 ? '' : 's'} available
          </p>
        </div>

        <div className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-[#9CA3AF]">Daily Streak</span>
            <div className="p-2.5 rounded-xl bg-orange-500/10 text-orange-400">
              <Flame className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {user.streakDays} <span className="text-sm font-bold text-orange-400">Days</span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] mt-1.5">Level {user.level || 1} • {user.experience || 0} XP</p>
        </div>

        <div className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-[#9CA3AF]">Quizzes Passed</span>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white font-mono">{quizzesCount}</div>
          <p className="text-[11px] text-[#9CA3AF] mt-1.5">
            {quizzesCount === 0 ? 'Complete a quiz to measure accuracy' : `Recorded accuracy: ${realAccuracy}%`}
          </p>
        </div>

        <div
          onClick={() => onSelectModule('advisor')}
          className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-blue-500/50 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-[#9CA3AF]">Current CGPA</span>
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 group-hover:scale-110 transition-transform">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {(user.cgpa || 0).toFixed(2)} <span className="text-sm font-bold text-blue-400">/ 5.0</span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] mt-1.5">
            Target: {(user.targetCgpa || 0).toFixed(2)} • Open CGPA Calculator
          </p>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Weekly Learning Performance</h3>
              <p className="text-xs text-[#9CA3AF]">Recorded Quiz Performance Across Study Days</p>
            </div>
            <span className="text-xs font-mono bg-[#0B0D11] text-[#F5C518] px-3 py-1 rounded-full border border-[#2A2E35]">
              Accuracy {realAccuracy}%
            </span>
          </div>

          <div className="h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyPerformance}>
                <defs>
                  <linearGradient id="scoreColor" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F5C518" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#F5C518" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#9CA3AF" fontSize={11} tickLine={false} />
                <YAxis stroke="#9CA3AF" fontSize={11} tickLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0B0D11', borderColor: '#2A2E35', borderRadius: '12px', fontSize: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="quizScore"
                  name="Quiz Score %"
                  stroke="#F5C518"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#scoreColor)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white mb-1">Subject Mastery Breakdown</h3>
            <p className="text-xs text-[#9CA3AF]">
              {hasPieData ? 'Based on your completed study activity' : 'Starts at 0% until you complete quizzes'}
            </p>
          </div>

          <div className="h-44 flex items-center justify-center">
            {hasPieData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={subjectMasteryData}
                    innerRadius={35}
                    outerRadius={55}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {subjectMasteryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0B0D11', borderColor: '#2A2E35', borderRadius: '8px', fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-xs text-[#9CA3AF] px-4 py-8 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] w-full">
                No quiz activity recorded yet. Complete a Learn to Earn quiz to populate mastery charts.
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#2A2E35]">
            {subjectMasteryData.map((sub, i) => (
              <div key={i} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-white">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: sub.color }} />
                  <span className="truncate max-w-[140px]">{sub.name}</span>
                </span>
                <span className="font-mono font-bold text-[#9CA3AF]">{sub.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Access Modules */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-white">Campus Modules</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <button
            type="button"
            onClick={() => onSelectModule('lte')}
            className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-[#F5C518] transition-all text-left group cursor-pointer"
          >
            <div className="p-3 rounded-xl bg-[#F5C518]/10 text-[#F5C518] w-fit mb-4 group-hover:scale-110 transition-transform">
              <GraduationCap className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white group-hover:text-[#F5C518]">Learn to Earn</h4>
            <p className="text-xs text-[#9CA3AF] mt-1">Study notes, AI Tutor, flashcards, revision timetable & quizzes.</p>
            <div className="mt-4 text-xs font-bold text-[#F5C518] flex items-center gap-1">
              Open Module <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('pulse')}
            className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-amber-500 transition-all text-left group cursor-pointer"
          >
            <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400 w-fit mb-4 group-hover:scale-110 transition-transform">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white group-hover:text-amber-400">Campus Pulse</h4>
            <p className="text-xs text-[#9CA3AF] mt-1">Official announcements, scholarships, alerts & issue reporting.</p>
            <div className="mt-4 text-xs font-bold text-amber-400 flex items-center gap-1">
              Open Pulse <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('navigator')}
            className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-blue-500 transition-all text-left group cursor-pointer"
          >
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 w-fit mb-4 group-hover:scale-110 transition-transform">
              <Map className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white group-hover:text-blue-400">Campus Navigator</h4>
            <p className="text-xs text-[#9CA3AF] mt-1">Google Maps campus directions & consent-based Locate a Friend.</p>
            <div className="mt-4 text-xs font-bold text-blue-400 flex items-center gap-1">
              Explore Map <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('advisor')}
            className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] hover:border-purple-500 transition-all text-left group cursor-pointer"
          >
            <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 w-fit mb-4 group-hover:scale-110 transition-transform">
              <Compass className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white group-hover:text-purple-400">Campus Advisor</h4>
            <p className="text-xs text-[#9CA3AF] mt-1">CV Builder, CGPA calculator, scholarships, policy Q&A & wellness.</p>
            <div className="mt-4 text-xs font-bold text-purple-400 flex items-center gap-1">
              Consult Advisor <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>
        </div>

        {/* Complementary Campus Utilities */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onSelectModule('events')}
            className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] hover:border-[#F5C518]/40 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-[#F5C518]" />
              <div>
                <p className="text-xs font-bold text-white">Campus Events & Calendar</p>
                <p className="text-[11px] text-[#9CA3AF]">Academic deadlines, workshops & seminars</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9CA3AF]" />
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('marketplace')}
            className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] hover:border-[#F5C518]/40 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <ShoppingBag className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="text-xs font-bold text-white">Student Marketplace</p>
                <p className="text-[11px] text-[#9CA3AF]">Books, study gear & campus peer services</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9CA3AF]" />
          </button>

          <button
            type="button"
            onClick={() => onSelectModule('helpdesk')}
            className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] hover:border-[#F5C518]/40 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <HelpCircle className="w-5 h-5 text-blue-400" />
              <div>
                <p className="text-xs font-bold text-white">Private Help Desk</p>
                <p className="text-[11px] text-[#9CA3AF]">Confidential department inquiries & mentorship</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9CA3AF]" />
          </button>
        </div>
      </div>
    </div>
  );
};
