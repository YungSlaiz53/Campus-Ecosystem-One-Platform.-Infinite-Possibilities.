import React, { useState, useEffect } from 'react';
import {
  Compass,
  FileText,
  Briefcase,
  TrendingUp,
  Calculator,
  Heart,
  Sparkles,
  Send,
  Plus,
  Trash2,
  Check,
  RefreshCw,
  BookOpen,
  RotateCcw,
  Save,
  GraduationCap,
  Award,
  ShieldAlert,
  AlertTriangle,
  Search,
} from 'lucide-react';
import type {
  AdvisorSubmodule,
  CVData,
  TherapyMessage,
  UserProfile,
  CourseGradeEntry,
  CgpaHistoryItem,
  University,
  KnowledgeSearchResult,
  CitationReference,
  RetrievalMethod,
} from '../../types';
import {
  getCVData,
  saveCVData,
  getTherapyMessages,
  saveTherapyMessage,
  recordUserActivity,
  resetStudentCgpa,
  searchKnowledgeDocsWithRag,
} from '../../services/db';
import {
  generateCoverLetter,
  generateTherapyResponse,
  askAi,
  synthesizeAiSearchAnswer,
} from '../../services/aiService';
import { CAREER_RECOMMENDATIONS } from '../../data/mockData';

interface CampusAdvisorModuleProps {
  user: UserProfile;
  university?: University | null;
  onUserUpdate: (updated: UserProfile) => void;
}

const SCHOLARSHIP_DIRECTORY = [
  {
    id: 'sch-ptdf',
    title: 'PTDF Undergraduate & Postgraduate Scholarship',
    sponsor: 'Petroleum Technology Development Fund',
    focus: 'Engineering, Sciences, ICT, Energy',
    status: 'Annual Cycle (Verify current portal window)',
  },
  {
    id: 'sch-chevening',
    title: 'Chevening & Commonwealth Masters Fellowships',
    sponsor: 'FCDO / Commonwealth Scholarship Commission',
    focus: 'Final-year students & graduates across all faculties',
    status: 'Typically opens Aug–Nov each year',
  },
  {
    id: 'sch-mastercard',
    title: 'Mastercard Foundation Scholars & Academic Grants',
    sponsor: 'Partner African & Global Universities',
    focus: 'Undergraduate & Graduate Leadership Scholars',
    status: 'Institutional nomination & online portal',
  },
];

export const CampusAdvisorModule: React.FC<CampusAdvisorModuleProps> = ({
  user,
  university,
  onUserUpdate,
}) => {
  const [activeSubmodule, setActiveSubmodule] = useState<AdvisorSubmodule>('cv');

  // CV Builder State
  const [cvData, setCvData] = useState<CVData | null>(null);

  // Cover Letter State
  const [clCompany, setClCompany] = useState('');
  const [clRole, setClRole] = useState('');
  const [clDesc, setClDesc] = useState('');
  const [generatedLetter, setGeneratedLetter] = useState<string | null>(null);
  const [isGeneratingCl, setIsGeneratingCl] = useState(false);

  // CGPA Calculator State
  const [currentCgpa, setCurrentCgpa] = useState<number>(user.cgpa || 0.0);
  const [completedCredits, setCompletedCredits] = useState<number>(user.completedCredits || 0);
  const [targetCgpa, setTargetCgpa] = useState<number>(user.targetCgpa || 0.0);
  const [remainingCredits, setRemainingCredits] = useState<number>(user.remainingCredits || 120);
  const [requiredGpaResult, setRequiredGpaResult] = useState<number | null>(null);
  const [courseEntries, setCourseEntries] = useState<CourseGradeEntry[]>(user.academicProgress || []);
  const [cgpaSavedMessage, setCgpaSavedMessage] = useState('');
  const [cgpaError, setCgpaError] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Therapy Talks AI Chat State
  const [therapyMessages, setTherapyMessages] = useState<TherapyMessage[]>([]);
  const [therapyInput, setTherapyInput] = useState('');
  const [isTherapyLoading, setIsTherapyLoading] = useState(false);

  // Academic Plan State
  const [planCourseList, setPlanCourseList] = useState(university?.courses?.slice(0, 6).join(', ') || '');
  const [planLevel, setPlanLevel] = useState(user.year || 'Year 2');
  const [planGoal, setPlanGoal] = useState('Balanced workload & high GPA');
  const [generatedPlan, setGeneratedPlan] = useState<{ text: string; source: string } | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);

  // Scholarships Tracker
  const [savedScholarships, setSavedScholarships] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`campus_scholarships_${user.id}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Policy Q&A
  const [policyQuery, setPolicyQuery] = useState('');
  const [policyResults, setPolicyResults] = useState<KnowledgeSearchResult[]>([]);
  const [policyAnswer, setPolicyAnswer] = useState<{
    text: string;
    source: string;
    hasOutdatedWarning: boolean;
    citations?: CitationReference[];
    retrievalMethod?: RetrievalMethod;
  } | null>(null);
  const [isSearchingPolicy, setIsSearchingPolicy] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    setCurrentCgpa(user.cgpa || 0.0);
    setCompletedCredits(user.completedCredits || 0);
    setTargetCgpa(user.targetCgpa || 0.0);
    setRemainingCredits(user.remainingCredits || 120);
    setCourseEntries(user.academicProgress || []);
  }, [user]);

  const loadInitialData = async () => {
    const [cv, msgs] = await Promise.all([getCVData(), getTherapyMessages()]);
    setCvData(cv);
    setTherapyMessages(msgs);
    calculateCgpaRecovery(user.cgpa || 0.0, user.completedCredits || 0, user.targetCgpa || 0.0, user.remainingCredits || 120);
  };

  const handleSaveCV = async (updated: CVData) => {
    setCvData(updated);
    await saveCVData(updated);
    const result = await recordUserActivity(
      user.id,
      'Updated CV',
      `Saved ATS Resume details for ${user.name}`,
      { careerDocsGenerated: (user.careerDocsGenerated || 0) + 1 },
      15,
      40
    );
    if (result) onUserUpdate(result);
  };

  const handleCreateCoverLetter = async () => {
    if (!clCompany || !clRole || !clDesc) return;
    setIsGeneratingCl(true);
    try {
      const skillsStr = cvData?.skills.join(', ') || 'TypeScript, React, Python, Research';
      const letter = await generateCoverLetter(clCompany, clRole, clDesc, skillsStr);
      setGeneratedLetter(letter);
      const updated = await recordUserActivity(
        user.id,
        'Generated Cover Letter',
        `Cover letter for ${clCompany} - ${clRole}`,
        {
          coverLettersGenerated: (user.coverLettersGenerated || 0) + 1,
          careerDocsGenerated: (user.careerDocsGenerated || 0) + 1,
        },
        15,
        30
      );
      if (updated) onUserUpdate(updated);
    } finally {
      setIsGeneratingCl(false);
    }
  };

  const calculateCgpaRecovery = (curr: number, comp: number, target: number, rem: number) => {
    if (rem <= 0 || target <= 0) {
      setRequiredGpaResult(null);
      return;
    }
    const totalCredits = comp + rem;
    const neededGpa = (target * totalCredits - curr * comp) / rem;
    setRequiredGpaResult(Math.min(Math.max(Math.round(neededGpa * 100) / 100, 0), 5.0));
  };

  const getGradePoint = (grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'): number => {
    switch (grade) {
      case 'A':
        return 5;
      case 'B':
        return 4;
      case 'C':
        return 3;
      case 'D':
        return 2;
      case 'E':
        return 1;
      default:
        return 0;
    }
  };

  const handleAddCourseRow = () => {
    setCgpaError('');
    setCourseEntries([
      ...courseEntries,
      {
        courseCode: `COSC${100 + (courseEntries.length + 1) * 10}`,
        courseTitle: 'New Course Subject',
        creditUnits: 3,
        grade: 'A',
        gradePoint: 5,
        semester: 'Year 1 Semester 1',
      },
    ]);
  };

  const handleRemoveCourseRow = (index: number) => {
    setCourseEntries(courseEntries.filter((_, i) => i !== index));
  };

  const handleCourseChange = (index: number, field: keyof CourseGradeEntry, val: any) => {
    const updated = [...courseEntries];
    if (field === 'grade') {
      const g = val as 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
      updated[index] = { ...updated[index], grade: g, gradePoint: getGradePoint(g) };
    } else {
      updated[index] = { ...updated[index], [field]: val };
    }
    setCourseEntries(updated);
  };

  const handleCalculateAndSaveCgpa = async () => {
    setCgpaError('');
    if (courseEntries.length === 0) {
      setCgpaError('Please add at least one course result to calculate CGPA.');
      return;
    }

    let totalUnits = 0;
    let totalPoints = 0;
    courseEntries.forEach((c) => {
      const units = Number(c.creditUnits) || 0;
      totalUnits += units;
      totalPoints += getGradePoint(c.grade) * units;
    });

    const calculatedCgpa = totalUnits > 0 ? Math.round((totalPoints / totalUnits) * 100) / 100 : 0.0;
    const semestersSet = new Set(courseEntries.map((c) => c.semester));

    const newHistoryItem: CgpaHistoryItem = {
      semesterName: `Semester Entry (${semestersSet.size} Semesters)`,
      gpa: calculatedCgpa,
      cgpa: calculatedCgpa,
      credits: totalUnits,
      gradePoints: totalPoints,
      date: new Date().toLocaleDateString(),
    };

    const updatedUser = await recordUserActivity(
      user.id,
      'Calculated CGPA',
      `Calculated CGPA: ${calculatedCgpa.toFixed(2)} (${totalUnits} Credit Units, ${totalPoints} GP)`,
      {
        cgpa: calculatedCgpa,
        targetCgpa: targetCgpa || 4.0,
        completedCredits: totalUnits,
        remainingCredits: Math.max(0, 120 - totalUnits),
        completedSemesters: semestersSet.size,
        completedCoursesCount: courseEntries.length,
        totalCreditUnits: totalUnits,
        totalGradePoints: totalPoints,
        cgpaSessions: (user.cgpaSessions || 0) + 1,
        academicProgress: courseEntries,
        cgpaHistory: [...(user.cgpaHistory || []), newHistoryItem],
      },
      20,
      30
    );

    if (updatedUser) {
      onUserUpdate(updatedUser);
      setCurrentCgpa(calculatedCgpa);
      setCompletedCredits(totalUnits);
      setRemainingCredits(Math.max(0, 120 - totalUnits));
      setCgpaSavedMessage('CGPA calculated and saved to your profile.');
      setTimeout(() => setCgpaSavedMessage(''), 3500);
      calculateCgpaRecovery(calculatedCgpa, totalUnits, targetCgpa, Math.max(0, 120 - totalUnits));
    }
  };

  const handleConfirmResetCgpa = async () => {
    const resetUser = await resetStudentCgpa(user.id, user.name);
    setConfirmResetOpen(false);
    if (resetUser) {
      onUserUpdate(resetUser);
      setCurrentCgpa(0.0);
      setCompletedCredits(0);
      setRemainingCredits(120);
      setCourseEntries([]);
      setRequiredGpaResult(null);
      setCgpaSavedMessage('CGPA reset back to 0.00.');
      setTimeout(() => setCgpaSavedMessage(''), 3000);
    }
  };

  const handleSendTherapyMessage = async () => {
    if (!therapyInput.trim()) return;
    const userMsg: TherapyMessage = {
      id: `m-${Date.now()}`,
      sender: 'user',
      text: therapyInput,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...therapyMessages, userMsg];
    setTherapyMessages(newHistory);
    await saveTherapyMessage(userMsg);
    setTherapyInput('');
    setIsTherapyLoading(true);

    try {
      const replyText = await generateTherapyResponse(userMsg.text);
      const aiReply: TherapyMessage = {
        id: `m-ai-${Date.now()}`,
        sender: 'ai',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sentiment: 'encouraging',
      };
      setTherapyMessages([...newHistory, aiReply]);
      await saveTherapyMessage(aiReply);

      const updatedUser = await recordUserActivity(
        user.id,
        'Therapy AI Session',
        'Completed Therapy Talks AI session',
        { therapySessionsCount: (user.therapySessionsCount || 0) + 1 },
        5,
        15
      );
      if (updatedUser) onUserUpdate(updatedUser);
    } finally {
      setIsTherapyLoading(false);
    }
  };

  const handleGenerateAcademicPlan = async () => {
    setIsGeneratingPlan(true);
    try {
      const prompt = `Create a structured semester academic registration and study workload plan for a ${planLevel} ${
        user.department || user.major
      } student at ${university?.name || 'the university'}.
Target Courses: ${planCourseList || 'Core Departmental Courses'}
Goal: ${planGoal}
Remind the student to verify official course prerequisites, maximum credit unit limits, and add/drop dates with their faculty adviser.`;

      const res = await askAi(
        prompt,
        'You are an academic study planner. Never claim authority over official university prerequisite approvals.',
        false
      );
      setGeneratedPlan({ text: res.text, source: res.source });
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const toggleSaveScholarship = (id: string) => {
    setSavedScholarships((prev) => {
      const next = prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id];
      try {
        localStorage.setItem(`campus_scholarships_${user.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSearchPolicy = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!policyQuery.trim()) return;
    setIsSearchingPolicy(true);
    try {
      const { results: matches, retrieval } = await searchKnowledgeDocsWithRag(
        policyQuery,
        university?.id || user.universityId
      );
      setPolicyResults(matches);
      const synth = await synthesizeAiSearchAnswer(
        policyQuery,
        matches.map((m) => ({
          documentId: m.document.id,
          title: m.document.title,
          category: m.document.category,
          source: m.document.source,
          summary: m.document.summary,
          matchingExcerpt: m.matchingExcerpt,
          institution: m.document.institution,
          academicSession: m.document.academicSession,
          reviewStatus: m.document.reviewStatus,
          lastVerifiedAt: m.document.lastVerifiedAt,
          pageNumber: m.pageNumber,
          citations: m.citations,
          retrievalMethod: m.retrievalMethod || retrieval.retrievalMethod,
        }))
      );
      setPolicyAnswer(synth);
    } finally {
      setIsSearchingPolicy(false);
    }
  };

  return (
    <div id="campus-advisor-module" className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto text-white">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/30">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-extrabold text-white">Campus Academic & Career Advisor</h2>
              <span className="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full font-bold">
                9-in-1 Suite
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              CV & Cover Letters, Career Pathways, CGPA Calculator, Academic Planning, Scholarships, University Policies & Wellness Support.
            </p>
          </div>
        </div>
      </div>

      {/* Submodule Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-[#0B0D11] p-1.5 rounded-xl border border-[#2A2E35]">
        {[
          { id: 'cv' as AdvisorSubmodule, label: 'ATS CV Builder', icon: FileText },
          { id: 'cover-letter' as AdvisorSubmodule, label: 'Cover Letter', icon: Briefcase },
          { id: 'academic-plan' as AdvisorSubmodule, label: 'Course Plan', icon: GraduationCap },
          { id: 'scholarships' as AdvisorSubmodule, label: 'Scholarships', icon: Award },
          { id: 'policies' as AdvisorSubmodule, label: 'Policy Q&A', icon: ShieldAlert },
          { id: 'career-path' as AdvisorSubmodule, label: 'Career Path', icon: TrendingUp },
          { id: 'industry' as AdvisorSubmodule, label: 'Industry Insights', icon: BookOpen },
          { id: 'cgpa' as AdvisorSubmodule, label: 'CGPA Calculator', icon: Calculator },
          { id: 'therapy' as AdvisorSubmodule, label: 'Therapy Talks AI', icon: Heart },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubmodule === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubmodule(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                isActive
                  ? 'bg-[#141821] text-white border border-[#F5C518]/40 shadow-sm font-bold'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#F5C518]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* CV BUILDER */}
      {activeSubmodule === 'cv' && cvData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4 max-h-[700px] overflow-y-auto">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#F5C518]" />
              Edit Campus ATS Resume Fields
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#9CA3AF] mb-1 font-semibold">Full Name</label>
                <input
                  type="text"
                  value={cvData.fullName}
                  onChange={(e) => handleSaveCV({ ...cvData, fullName: e.target.value })}
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#9CA3AF] mb-1 font-semibold">University Email</label>
                <input
                  type="text"
                  value={cvData.email}
                  onChange={(e) => handleSaveCV({ ...cvData, email: e.target.value })}
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider">Experience Bullet Points</h4>
              {cvData.experience.map((exp, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2 text-xs">
                  <div className="font-bold text-white">
                    {exp.title} • {exp.company}
                  </div>
                  {exp.bullets.map((b, bIdx) => (
                    <textarea
                      key={bIdx}
                      value={b}
                      onChange={(e) => {
                        const newExp = [...cvData.experience];
                        newExp[idx].bullets[bIdx] = e.target.value;
                        handleSaveCV({ ...cvData, experience: newExp });
                      }}
                      rows={2}
                      className="w-full bg-[#141821] border border-[#2A2E35] rounded-lg p-2 text-xs text-white"
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white text-slate-900 shadow-2xl font-sans text-xs space-y-4 max-h-[700px] overflow-y-auto">
            <div className="text-center border-b border-slate-300 pb-3">
              <h1 className="text-xl font-extrabold uppercase tracking-wide text-slate-900">{cvData.fullName}</h1>
              <div className="text-[11px] text-slate-600 font-mono mt-1">
                {cvData.email} • {cvData.phone} • {cvData.linkedin}
              </div>
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase text-slate-900 border-b border-slate-300 pb-0.5 mb-2">Education</h2>
              {cvData.education.map((edu, idx) => (
                <div key={idx} className="flex justify-between text-xs">
                  <div>
                    <span className="font-bold">{edu.institution}</span> — <span>{edu.degree}</span>
                  </div>
                  <div className="font-mono text-slate-600">
                    {edu.graduationYear} (GPA: {edu.gpa})
                  </div>
                </div>
              ))}
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase text-slate-900 border-b border-slate-300 pb-0.5 mb-2">Experience</h2>
              {cvData.experience.map((exp, idx) => (
                <div key={idx} className="space-y-1 mb-2">
                  <div className="flex justify-between font-bold">
                    <span>
                      {exp.title} | {exp.company}
                    </span>
                    <span className="font-mono text-slate-600 text-[11px]">{exp.duration}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700">
                    {exp.bullets.map((bullet, bIdx) => (
                      <li key={bIdx}>{bullet}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase text-slate-900 border-b border-slate-300 pb-0.5 mb-2">Technical Skills</h2>
              <div className="text-[11px] text-slate-700">{cvData.skills.join(' • ')}</div>
            </div>
          </div>
        </div>
      )}

      {/* COVER LETTER */}
      {activeSubmodule === 'cover-letter' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#F5C518]" />
              Generate Customized Cover Letter
            </h3>
            <div className="space-y-3 text-xs">
              <input
                type="text"
                value={clCompany}
                onChange={(e) => setClCompany(e.target.value)}
                placeholder="Target company"
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={clRole}
                onChange={(e) => setClRole(e.target.value)}
                placeholder="Job / internship title"
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <textarea
                value={clDesc}
                onChange={(e) => setClDesc(e.target.value)}
                rows={4}
                placeholder="Paste key requirements..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white text-xs"
              />
              <button
                onClick={handleCreateCoverLetter}
                disabled={isGeneratingCl || !clCompany || !clRole}
                className="w-full py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGeneratingCl ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isGeneratingCl ? 'Generating...' : 'Generate Cover Letter'}
              </button>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider">Generated Cover Letter</h4>
            {generatedLetter ? (
              <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs text-[#9CA3AF] leading-relaxed whitespace-pre-wrap max-h-[500px] overflow-y-auto">
                {generatedLetter}
              </div>
            ) : (
              <div className="p-12 text-center text-xs text-[#9CA3AF]">
                Fill in the job details to draft a customized cover letter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACADEMIC PLANNING & COURSE REGISTRATION GUIDANCE */}
      {activeSubmodule === 'academic-plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#F5C518]" />
              Academic Planning & Course Registration Guidance
            </h3>
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                AI Study Recommendation — always verify official course prerequisites, minimum/maximum credit loads, and portal deadlines with your Departmental Level Adviser.
              </span>
            </div>

            {university && (
              <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-1">
                <div className="font-bold text-[#F5C518]">{university.name} Calendar Overview</div>
                <div className="text-[#9CA3AF]">{university.academicCalendarSummary || 'Two-semester academic calendar.'}</div>
              </div>
            )}

            <div>
              <label className="block text-[#9CA3AF] mb-1 font-semibold">Current Level</label>
              <input
                type="text"
                value={planLevel}
                onChange={(e) => setPlanLevel(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-[#9CA3AF] mb-1 font-semibold">Target Courses for Semester</label>
              <textarea
                rows={3}
                value={planCourseList}
                onChange={(e) => setPlanCourseList(e.target.value)}
                placeholder="e.g. COSC301, COSC305, MATH204, GST201"
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white"
              />
            </div>

            <div>
              <label className="block text-[#9CA3AF] mb-1 font-semibold">Planning Objective</label>
              <input
                type="text"
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
            </div>

            <button
              onClick={handleGenerateAcademicPlan}
              disabled={isGeneratingPlan}
              className="w-full py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold flex items-center justify-center gap-2"
            >
              {isGeneratingPlan ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate Semester Study Plan
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#F5C518] uppercase">Recommended Course Load Plan</h4>
              {generatedPlan && <span className="text-[10px] text-[#9CA3AF]">{generatedPlan.source}</span>}
            </div>
            {generatedPlan ? (
              <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs text-gray-200 whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto">
                {generatedPlan.text}
              </div>
            ) : (
              <div className="p-12 text-center text-xs text-[#9CA3AF]">
                Enter your semester courses on the left to generate a balanced study & registration checklist.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SCHOLARSHIPS & DEADLINES */}
      {activeSubmodule === 'scholarships' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-[#F5C518]" />
                Scholarships, Grants & Fellowship Guidance
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Bookmark opportunities and confirm active submission deadlines directly on sponsor & university portals.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SCHOLARSHIP_DIRECTORY.map((sch) => {
              const saved = savedScholarships.includes(sch.id);
              return (
                <div key={sch.id} className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2.5 text-xs">
                  <div className="font-bold text-white">{sch.title}</div>
                  <div className="text-[#F5C518]">{sch.sponsor}</div>
                  <p className="text-[#9CA3AF]">Focus: {sch.focus}</p>
                  <div className="text-[11px] text-amber-300">{sch.status}</div>
                  <button
                    onClick={() => toggleSaveScholarship(sch.id)}
                    className={`w-full py-2 rounded-lg font-bold border ${
                      saved
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#141821] border-[#2A2E35] text-white'
                    }`}
                  >
                    {saved ? '✓ Saved to My List' : 'Track Opportunity'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* UNIVERSITY POLICY Q&A */}
      {activeSubmodule === 'policies' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F5C518]" />
              {university?.abbreviation || 'University'} Policy & Regulations Q&A
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Answers are strictly grounded in indexed university documents with session & verification warnings.
            </p>
          </div>

          <form onSubmit={handleSearchPolicy} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-2.5" />
              <input
                type="text"
                value={policyQuery}
                onChange={(e) => setPolicyQuery(e.target.value)}
                placeholder="Ask about hostel regulations, examination rules, registration deadlines..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={isSearchingPolicy}
              className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs"
            >
              {isSearchingPolicy ? 'Searching...' : 'Ask Policy KB'}
            </button>
          </form>

          {policyAnswer && (
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#F5C518]/30 space-y-2.5 text-xs">
              {policyAnswer.hasOutdatedWarning && (
                <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>One or more matched records are marked Needs Review or Outdated — verify with your Registry.</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-[#F5C518] font-bold">{policyAnswer.source}</span>
                {policyAnswer.retrievalMethod && policyAnswer.retrievalMethod !== 'none' && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#141821] border border-[#2A2E35] text-emerald-300 font-semibold">
                    {policyAnswer.retrievalMethod === 'hybrid-local-embeddings'
                      ? 'Grounded: Local Embeddings + BM25'
                      : 'Grounded: Lexical BM25'}
                  </span>
                )}
              </div>
              <p className="text-gray-200 whitespace-pre-wrap leading-relaxed">{policyAnswer.text}</p>
              {policyAnswer.citations && policyAnswer.citations.length > 0 && (
                <div className="pt-2 border-t border-[#2A2E35] space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#9CA3AF]">
                    Citations ({policyAnswer.citations.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {policyAnswer.citations.map((cit, idx) => (
                      <div key={`${cit.documentId}-${idx}`} className="p-2 rounded-lg bg-[#141821] border border-[#2A2E35] text-[11px]">
                        <div className="font-semibold text-white">
                          [{idx + 1}] {cit.title}
                          {cit.pageNumber ? ` (p. ${cit.pageNumber})` : ''}
                        </div>
                        <div className="text-[10px] text-[#9CA3AF]">
                          {cit.source} • {cit.reviewStatus}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {policyResults.length > 0 && (
            <div className="space-y-2">
              {policyResults.map((r) => (
                <div key={r.document.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      {r.document.title}
                      {r.pageNumber ? ` • Page ${r.pageNumber}` : ''}
                    </span>
                    <span className="text-[10px] text-[#F5C518]">
                      {r.document.reviewStatus} • {r.document.academicSession}
                    </span>
                  </div>
                  <p className="text-[#9CA3AF]">{r.matchingExcerpt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CAREER PATH */}
      {activeSubmodule === 'career-path' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CAREER_RECOMMENDATIONS.map((rec, idx) => (
            <div key={idx} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-[#F5C518]">{rec.matchScore}% Match</span>
                <span className="text-[10px] bg-[#2A2E35] text-white px-2 py-0.5 rounded">{rec.industry}</span>
              </div>
              <h3 className="text-base font-bold text-white">{rec.roleTitle}</h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">{rec.description}</p>
              <div className="text-xs font-mono text-emerald-400 font-bold">{rec.averageSalary}</div>
              <div className="flex flex-wrap gap-1">
                {rec.requiredSkills.map((s, i) => (
                  <span key={i} className="text-[10px] bg-[#0B0D11] text-white px-2 py-0.5 rounded border border-[#2A2E35]">
                    {s}
                  </span>
                ))}
              </div>
              <div className="pt-2 border-t border-[#2A2E35] text-[11px] space-y-1">
                <span className="font-bold text-[#F5C518]">Preparation Roadmap:</span>
                {rec.roadmap.map((step, sIdx) => (
                  <div key={sIdx} className="text-[#9CA3AF]">
                    • {step}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* INDUSTRY INSIGHTS */}
      {activeSubmodule === 'industry' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <h3 className="text-sm font-bold text-white">Top High-Demand Graduate Capabilities</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
              <div className="font-bold text-[#F5C518]">1. Privacy-First Applied AI</div>
              <p className="text-[#9CA3AF]">Local LLM deployment, structured evaluation, and grounded retrieval engineering.</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
              <div className="font-bold text-blue-400">2. Resilient Offline-First Web Apps</div>
              <p className="text-[#9CA3AF]">Progressive Web Apps, IndexedDB synchronization, and low-bandwidth optimization.</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
              <div className="font-bold text-purple-400">3. Systems Security & Governance</div>
              <p className="text-[#9CA3AF]">Authentication hardening, consent-driven data flows, and tenant isolation.</p>
            </div>
          </div>
        </div>
      )}

      {/* CGPA CALCULATOR */}
      {activeSubmodule === 'cgpa' && (
        <div className="max-w-4xl mx-auto p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#2A2E35] pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/30">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Academic CGPA Calculator & Course Ledger</h3>
                <p className="text-xs text-[#9CA3AF]">Enter course grades to compute official CGPA and recovery targets</p>
              </div>
            </div>

            {!confirmResetOpen ? (
              <button
                onClick={() => setConfirmResetOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset CGPA Data
              </button>
            ) : (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-red-500/15 border border-red-500/40 text-xs">
                <span className="text-red-200">Reset CGPA to 0.00?</span>
                <button onClick={handleConfirmResetCgpa} className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold">
                  Confirm
                </button>
                <button onClick={() => setConfirmResetOpen(false)} className="px-2.5 py-1 rounded-lg bg-[#2A2E35] text-white">
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <span className="text-[11px] text-[#9CA3AF] uppercase font-bold">Current CGPA</span>
              <div className="text-2xl font-black text-[#F5C518] font-mono mt-1">{(user.cgpa || 0.0).toFixed(2)}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <span className="text-[11px] text-[#9CA3AF] uppercase font-bold">Completed Credits</span>
              <div className="text-2xl font-black text-white font-mono mt-1">{user.completedCredits || 0} Units</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <span className="text-[11px] text-[#9CA3AF] uppercase font-bold">Grade Points</span>
              <div className="text-2xl font-black text-blue-400 font-mono mt-1">{user.totalGradePoints || 0}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <span className="text-[11px] text-[#9CA3AF] uppercase font-bold">Courses Recorded</span>
              <div className="text-2xl font-black text-purple-400 font-mono mt-1">{courseEntries.length}</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-3">
            <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider">CGPA Goal & Recovery Parameters</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#9CA3AF] mb-1 font-semibold">Target CGPA Goal</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.0"
                  max="5.0"
                  value={targetCgpa}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    setTargetCgpa(val);
                    calculateCgpaRecovery(currentCgpa, completedCredits, val, remainingCredits);
                  }}
                  className="w-full bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[#9CA3AF] mb-1 font-semibold">Remaining Credit Units</label>
                <input
                  type="number"
                  min="0"
                  value={remainingCredits}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 0;
                    setRemainingCredits(val);
                    calculateCgpaRecovery(currentCgpa, completedCredits, targetCgpa, val);
                  }}
                  className="w-full bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
            </div>

            {requiredGpaResult !== null && (
              <div className="p-3 rounded-lg bg-[#141821] border border-[#F5C518]/30 text-center space-y-1 mt-2">
                <span className="text-[11px] text-[#9CA3AF]">Required Average GPA in Remaining Courses:</span>
                <div className="text-xl font-extrabold text-[#F5C518] font-mono">
                  {requiredGpaResult > 5.0 ? '> 5.00 (Requires course retakes)' : `${requiredGpaResult.toFixed(2)} / 5.00`}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Course Results List</h4>
              <button
                onClick={handleAddCourseRow}
                className="px-3 py-1.5 rounded-xl bg-[#F5C518]/10 hover:bg-[#F5C518]/20 text-[#F5C518] border border-[#F5C518]/30 text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Course
              </button>
            </div>

            {cgpaError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300">{cgpaError}</div>
            )}

            {courseEntries.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
                <p className="text-xs text-[#9CA3AF]">No academic course results entered yet. Starting CGPA is 0.00.</p>
                <button onClick={handleAddCourseRow} className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs">
                  Enter First Course Grade
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2A2E35] bg-[#0B0D11]">
                <table className="w-full text-left text-xs text-[#9CA3AF]">
                  <thead className="bg-[#141821] text-white text-[11px] uppercase font-bold border-b border-[#2A2E35]">
                    <tr>
                      <th className="p-3">Course Code</th>
                      <th className="p-3">Course Title</th>
                      <th className="p-3">Units</th>
                      <th className="p-3">Grade</th>
                      <th className="p-3">Grade Point</th>
                      <th className="p-3">Semester</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A2E35]">
                    {courseEntries.map((c, idx) => (
                      <tr key={idx}>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={c.courseCode}
                            onChange={(e) => handleCourseChange(idx, 'courseCode', e.target.value)}
                            className="w-24 bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white font-mono uppercase text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={c.courseTitle}
                            onChange={(e) => handleCourseChange(idx, 'courseTitle', e.target.value)}
                            className="w-full min-w-[140px] bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="1"
                            max="6"
                            value={c.creditUnits}
                            onChange={(e) => handleCourseChange(idx, 'creditUnits', parseInt(e.target.value) || 1)}
                            className="w-16 bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white text-center font-mono text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <select
                            value={c.grade}
                            onChange={(e) => handleCourseChange(idx, 'grade', e.target.value)}
                            className="bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white font-bold font-mono text-xs"
                          >
                            <option value="A">A (5 pts)</option>
                            <option value="B">B (4 pts)</option>
                            <option value="C">C (3 pts)</option>
                            <option value="D">D (2 pts)</option>
                            <option value="E">E (1 pt)</option>
                            <option value="F">F (0 pts)</option>
                          </select>
                        </td>
                        <td className="p-2.5 font-mono text-white font-bold">{c.creditUnits * c.gradePoint} pts</td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={c.semester}
                            onChange={(e) => handleCourseChange(idx, 'semester', e.target.value)}
                            className="w-32 bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white text-xs"
                          />
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={() => handleRemoveCourseRow(idx)}
                            className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#2A2E35]">
            {cgpaSavedMessage ? (
              <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                <Check className="w-4 h-4" /> {cgpaSavedMessage}
              </span>
            ) : (
              <span className="text-xs text-[#9CA3AF]">Updates CGPA, credit units, and total grade points immediately.</span>
            )}

            <button
              onClick={handleCalculateAndSaveCgpa}
              className="px-5 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Calculate & Save Results
            </button>
          </div>
        </div>
      )}

      {/* THERAPY TALKS AI */}
      {activeSubmodule === 'therapy' && (
        <div className="max-w-2xl mx-auto p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4 flex flex-col h-[550px]">
          <div className="flex items-center justify-between border-b border-[#2A2E35] pb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-pink-500/15 text-pink-400 border border-pink-500/30">
                <Heart className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Therapy Talks AI</h3>
                <p className="text-[11px] text-[#9CA3AF]">Confidential study stress & wellness listener (not a clinical diagnosis tool)</p>
              </div>
            </div>
            <span className="text-[10px] bg-pink-500/20 text-pink-300 px-2 py-0.5 rounded-full font-bold">Private</span>
          </div>

          <div className="p-2.5 rounded-xl bg-[#0B0D11] border border-pink-500/25 text-[11px] text-[#9CA3AF] shrink-0">
            <strong className="text-pink-300">Support Boundaries:</strong> This study wellness assistant offers general reflection only and does not provide medical, psychological, or crisis intervention services. If you are in urgent distress, contact your university Counseling &amp; Guidance Unit or University Health Services immediately.
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-2">
            {therapyMessages.map((msg) => (
              <div key={msg.id} className={`flex gap-3 text-xs ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.sender === 'ai' && (
                  <div className="w-7 h-7 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-400 flex items-center justify-center shrink-0">
                    <Heart className="w-3.5 h-3.5" />
                  </div>
                )}
                <div
                  className={`p-3.5 rounded-2xl max-w-md leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[#F5C518] text-[#0B0D11] font-semibold rounded-tr-none'
                      : 'bg-[#0B0D11] border border-[#2A2E35] text-white rounded-tl-none'
                  }`}
                >
                  {msg.text}
                  <div className={`text-[9px] mt-1 text-right ${msg.sender === 'user' ? 'text-[#0B0D11]/60' : 'text-[#9CA3AF]'}`}>
                    {msg.timestamp}
                  </div>
                </div>
              </div>
            ))}
            {isTherapyLoading && (
              <div className="flex gap-3 text-xs text-[#9CA3AF] items-center">
                <Heart className="w-4 h-4 text-pink-400 animate-pulse" />
                <span>Thinking...</span>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#2A2E35] flex gap-2 shrink-0">
            <input
              type="text"
              value={therapyInput}
              onChange={(e) => setTherapyInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendTherapyMessage()}
              placeholder="Share what's on your mind regarding exams or stress..."
              className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
            />
            <button
              onClick={handleSendTherapyMessage}
              disabled={isTherapyLoading || !therapyInput}
              className="px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-600 text-white font-bold text-xs"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
