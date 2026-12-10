import React, { useState, useEffect, useRef } from 'react';
import {
  GraduationCap,
  Check,
  Award,
  Sparkles,
  BookOpen,
  ArrowRight,
  Clock,
  BarChart3,
  RefreshCw,
  Play,
  CheckCircle,
  XCircle,
  CheckCircle2,
  Trophy,
  Flame,
  Medal,
  Upload,
  Bot,
  Layers,
  Calendar,
  Target,
  Timer,
  Library,
  Plus,
  Trash2,
  RotateCw,
  Send,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import type {
  LectureNote,
  Quiz,
  QuizResult,
  UserProfile,
  University,
  Flashcard,
  StudyGoal,
  RevisionSlot,
  KnowledgeDocument,
} from '../../types';
import {
  getAllLectureNotes,
  saveLectureNote,
  saveQuizResult,
  getAllQuizResults,
  getAllUsers,
  recordUserActivity,
  getStudyGoals,
  saveStudyGoal,
  deleteStudyGoal,
  getRevisionSlots,
  saveRevisionSlot,
  deleteRevisionSlot,
  getAllKnowledgeDocs,
} from '../../services/db';
import { generateQuizFromNotes, askAiTutor } from '../../services/aiService';
import { extractDocumentFromFile } from '../../utils/documentExtractor';

interface LearnToEarnModuleProps {
  user: UserProfile;
  university?: University | null;
  onUserUpdate: (updated: UserProfile) => void;
}

type LteTab =
  | 'notes'
  | 'quiz'
  | 'tutor'
  | 'flashcards'
  | 'study-plan'
  | 'practice-exam'
  | 'resources'
  | 'analytics'
  | 'leaderboard';

export const LearnToEarnModule: React.FC<LearnToEarnModuleProps> = ({
  user,
  university,
  onUserUpdate,
}) => {
  const [notes, setNotes] = useState<LectureNote[]>([]);
  const [activeTab, setActiveTab] = useState<LteTab>('notes');
  const [selectedNote, setSelectedNote] = useState<LectureNote | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);

  // Quiz execution state
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState<number[]>([]);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizScoreResult, setQuizScoreResult] = useState<QuizResult | null>(null);
  const [showTeachingSummary, setShowTeachingSummary] = useState(true);

  // Timed Practice Exam state
  const [examQuestions, setExamQuestions] = useState<Quiz['questions']>([]);
  const [examIdx, setExamIdx] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examRunning, setExamRunning] = useState(false);
  const [examSecondsLeft, setExamSecondsLeft] = useState(300);
  const [examResult, setExamResult] = useState<{ score: number; correct: number; total: number } | null>(null);
  const examTimerRef = useRef<number | null>(null);

  // Note creation uploader state
  const [isUploading, setIsUploading] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Computer Science');
  const [newContent, setNewContent] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [fileDifficulty, setFileDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [quizResultsHistory, setQuizResultsHistory] = useState<QuizResult[]>([]);
  const [leaderboardUsers, setLeaderboardUsers] = useState<UserProfile[]>([]);

  // Grounded AI Tutor state
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorMessages, setTutorMessages] = useState<
    Array<{ id: string; role: 'user' | 'tutor'; text: string; source?: string }>
  >([]);
  const [isTutorLoading, setIsTutorLoading] = useState(false);

  // Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`campus_flashcards_${user.id}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Study Goals & Revision Timetable
  const [studyGoals, setStudyGoals] = useState<StudyGoal[]>([]);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHours, setGoalHours] = useState(4);
  const [goalDeadline, setGoalDeadline] = useState('');

  const [revisionSlots, setRevisionSlots] = useState<RevisionSlot[]>([]);
  const [slotDay, setSlotDay] = useState('Monday');
  const [slotTime, setSlotTime] = useState('16:00 - 18:00');
  const [slotCourse, setSlotCourse] = useState('');
  const [slotTopic, setSlotTopic] = useState('');

  // Curated Resources
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocument[]>([]);

  useEffect(() => {
    loadData();
  }, [activeTab, user.universityId]);

  useEffect(() => {
    if (!examRunning) {
      if (examTimerRef.current) window.clearInterval(examTimerRef.current);
      return;
    }
    examTimerRef.current = window.setInterval(() => {
      setExamSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(examTimerRef.current!);
          submitPracticeExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (examTimerRef.current) window.clearInterval(examTimerRef.current);
    };
  }, [examRunning]);

  const loadData = async () => {
    const list = await getAllLectureNotes();
    setNotes(list);
    if (list.length > 0 && !selectedNote) {
      setSelectedNote(list[0]);
    }
    const history = await getAllQuizResults();
    setQuizResultsHistory(history);

    const allUsers = await getAllUsers();
    const rankedStudents = allUsers
      .filter((u) => u.role === 'student' && u.points > 0)
      .sort((a, b) => b.points - a.points || b.streakDays - a.streakDays || b.experience - a.experience);
    setLeaderboardUsers(rankedStudents);

    const [goals, slots, docs] = await Promise.all([
      getStudyGoals(),
      getRevisionSlots(),
      getAllKnowledgeDocs(university?.id || user.universityId),
    ]);
    setStudyGoals(goals);
    setRevisionSlots(slots);
    setKnowledgeDocs(docs);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFile(file);
    setUploadStatus(`Extracting text from "${file.name}"...`);
    if (!newTitle) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setNewTitle(cleanName);
    }

    try {
      const extracted = await extractDocumentFromFile(file);
      setNewContent(extracted.text);

      if (
        extracted.wordCount > 600 ||
        file.size > 500000 ||
        /algorithm|consensus|fourier|quantum|differential|matrix|theorem|pathology|biochemistry/i.test(extracted.text)
      ) {
        setFileDifficulty('Hard');
      } else if (extracted.wordCount > 250 || file.size > 150000) {
        setFileDifficulty('Medium');
      } else {
        setFileDifficulty('Easy');
      }

      const warnText = extracted.warnings.length > 0 ? ` Note: ${extracted.warnings[0]}` : '';
      setUploadStatus(
        `Extracted ${extracted.wordCount} words across ${extracted.pageCount} page(s) from "${file.name}".${warnText}`
      );
    } catch (err: any) {
      setNewContent('');
      setUploadStatus(err?.message || `Could not extract readable text from "${file.name}".`);
    }
  };

  const getDifficultyPoints = (diff?: 'Easy' | 'Medium' | 'Hard') => {
    switch (diff) {
      case 'Easy':
        return 50;
      case 'Hard':
        return 200;
      case 'Medium':
      default:
        return 100;
    }
  };

  const getDifficultyBadge = (diff?: 'Easy' | 'Medium' | 'Hard') => {
    switch (diff) {
      case 'Easy':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'Hard':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'Medium':
      default:
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
    }
  };

  const handleCreateNoteAndQuiz = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    setIsGeneratingAi(true);
    setUploadStatus(null);

    try {
      const aiData = await generateQuizFromNotes(newTitle, newContent);
      const diff = aiData.difficulty || fileDifficulty || 'Medium';
      const ptsVal = getDifficultyPoints(diff);
      const noteId = `note-${Date.now()}`;

      const newQuiz: Quiz = {
        id: `quiz-${Date.now()}`,
        noteId,
        universityId: university?.id || user.universityId,
        title: `${newTitle} Practice Quiz`,
        subject: newSubject,
        pointsValue: ptsVal,
        difficulty: diff,
        createdAt: new Date().toISOString().split('T')[0],
        questions: aiData.quizzes,
      };

      const note: LectureNote = {
        id: noteId,
        universityId: university?.id || user.universityId,
        title: newTitle,
        subject: newSubject,
        content: newContent,
        summary: aiData.summary,
        keyConcepts: aiData.keyConcepts,
        flashcards: aiData.flashcards,
        difficulty: diff,
        quizzes: [newQuiz],
        uploadedAt: new Date().toISOString().split('T')[0],
        fileSize: uploadedFile ? `${(uploadedFile.size / 1024 / 1024).toFixed(2)} MB` : '0.1 MB',
        fileName: uploadedFile ? uploadedFile.name : undefined,
      };

      await saveLectureNote(note);

      const updatedUser = await recordUserActivity(
        user.id,
        'Uploaded Lecture Document',
        `Analyzed "${newTitle}" (${diff} Difficulty) -> Quiz created worth ${ptsVal} PTS`,
        {
          totalUploads: (user.totalUploads || 0) + 1,
          pdfStudiedCount: (user.pdfStudiedCount || 0) + 1,
          studySessionsCount: (user.studySessionsCount || 0) + 1,
        },
        10,
        25
      );
      if (updatedUser) onUserUpdate(updatedUser);

      setUploadStatus(`Processed via ${aiData.aiSource || 'Study Engine'}`);
      await loadData();
      setSelectedNote(note);
      setIsUploading(false);
      setNewTitle('');
      setNewContent('');
      setUploadedFile(null);
    } catch (err) {
      console.error('Failed to create note quiz:', err);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const startQuiz = (quiz: Quiz) => {
    setActiveQuiz(quiz);
    setCurrentQuestionIdx(0);
    setUserAnswers([]);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setQuizFinished(false);
    setQuizScoreResult(null);
    setShowTeachingSummary(true);
    setActiveTab('quiz');
  };

  const handleSelectOption = (idx: number) => {
    if (showExplanation) return;
    setSelectedAnswer(idx);
  };

  const handleConfirmAnswer = () => {
    if (selectedAnswer === null || !activeQuiz) return;
    const newAnswers = [...userAnswers, selectedAnswer];
    setUserAnswers(newAnswers);
    setShowExplanation(true);
  };

  const handleNextQuestion = async () => {
    if (!activeQuiz) return;

    if (currentQuestionIdx + 1 < activeQuiz.questions.length) {
      setCurrentQuestionIdx(currentQuestionIdx + 1);
      setSelectedAnswer(null);
      setShowExplanation(false);
    } else {
      let correctCount = 0;
      activeQuiz.questions.forEach((q, i) => {
        if (userAnswers[i] === q.correctAnswerIndex) {
          correctCount++;
        }
      });

      const percentage = Math.round((correctCount / activeQuiz.questions.length) * 100);
      const pointsEarned = Math.round((percentage / 100) * activeQuiz.pointsValue);

      const result: QuizResult = {
        id: `res-${Date.now()}`,
        quizId: activeQuiz.id,
        quizTitle: activeQuiz.title,
        subject: activeQuiz.subject,
        score: percentage,
        totalQuestions: activeQuiz.questions.length,
        pointsEarned,
        completedAt: new Date().toISOString().split('T')[0],
        userAnswers,
      };

      await saveQuizResult(result);
      setQuizScoreResult(result);
      setQuizFinished(true);

      const attempted = (user.quizzesAttempted || 0) + 1;
      const completed = (user.quizzesCompleted || 0) + 1;
      const totalCorrect = (user.quizCorrectAnswers || 0) + correctCount;
      const totalWrong = (user.quizWrongAnswers || 0) + (activeQuiz.questions.length - correctCount);
      const totalAttemptedQuestions = totalCorrect + totalWrong;
      const newAccuracy = totalAttemptedQuestions > 0 ? Math.round((totalCorrect / totalAttemptedQuestions) * 100) : percentage;
      const highestScore = Math.max(user.highestQuizScore || 0, percentage);
      const lowestScore =
        (user.quizzesCompleted || 0) === 0 ? percentage : Math.min(user.lowestQuizScore || percentage, percentage);

      const updatedUser = await recordUserActivity(
        user.id,
        'Completed AI Quiz',
        `Completed "${activeQuiz.title}" with score ${percentage}% (${correctCount}/${activeQuiz.questions.length} correct)`,
        {
          quizzesCompleted: completed,
          quizzesAttempted: attempted,
          quizCorrectAnswers: totalCorrect,
          quizWrongAnswers: totalWrong,
          quizAccuracy: newAccuracy,
          highestQuizScore: highestScore,
          lowestQuizScore: lowestScore,
        },
        pointsEarned,
        Math.round(pointsEarned * 0.5) + 20
      );

      if (updatedUser) onUserUpdate(updatedUser);
      await loadData();
    }
  };

  // Grounded AI Tutor
  const handleAskTutor = async () => {
    if (!tutorQuestion.trim()) return;
    const q = tutorQuestion.trim();
    setTutorQuestion('');
    setTutorMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setIsTutorLoading(true);
    try {
      const response = await askAiTutor({
        question: q,
        noteTitle: selectedNote?.title,
        noteContent: selectedNote?.content,
        knowledgeDocs,
      });
      setTutorMessages((prev) => [
        ...prev,
        {
          id: `t-${Date.now()}`,
          role: 'tutor',
          text: response.text,
          source: response.source,
        },
      ]);
      const updated = await recordUserActivity(
        user.id,
        'AI Study Tutor Session',
        `Asked grounded study question${selectedNote ? ` on "${selectedNote.title}"` : ''}`,
        {
          aiStudySessionsCount: (user.aiStudySessionsCount || 0) + 1,
          studySessionsCount: (user.studySessionsCount || 0) + 1,
        },
        5,
        15
      );
      if (updated) onUserUpdate(updated);
    } finally {
      setIsTutorLoading(false);
    }
  };

  // Flashcards deck for selected note
  const activeFlashcards: Flashcard[] = React.useMemo(() => {
    if (!selectedNote) return [];
    if (selectedNote.flashcards && selectedNote.flashcards.length > 0) {
      return selectedNote.flashcards;
    }
    if (selectedNote.keyConcepts && selectedNote.keyConcepts.length > 0) {
      return selectedNote.keyConcepts.map((kc, idx) => ({
        id: `${selectedNote.id}-fc-${idx}`,
        front: `${selectedNote.title} — Concept ${idx + 1}`,
        back: kc,
      }));
    }
    return [
      {
        id: `${selectedNote.id}-fc-0`,
        front: selectedNote.title,
        back: selectedNote.summary || selectedNote.content.slice(0, 220),
      },
    ];
  }, [selectedNote]);

  const toggleMasteredCard = (cardId: string) => {
    setMasteredIds((prev) => {
      const next = prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId];
      try {
        localStorage.setItem(`campus_flashcards_${user.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Study Goals handlers
  const handleAddStudyGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const goal: StudyGoal = {
      id: `goal-${Date.now()}`,
      title: goalTitle.trim(),
      targetHours: Math.max(1, goalHours),
      completedHours: 0,
      deadline: goalDeadline || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      completed: false,
    };
    await saveStudyGoal(goal);
    setGoalTitle('');
    setGoalDeadline('');
    await loadData();
  };

  const handleToggleGoal = async (goal: StudyGoal) => {
    const completed = !goal.completed;
    await saveStudyGoal({
      ...goal,
      completed,
      completedHours: completed ? goal.targetHours : goal.completedHours,
    });
    if (completed) {
      const updated = await recordUserActivity(
        user.id,
        'Completed Study Goal',
        `Completed "${goal.title}" (${goal.targetHours}h target)`,
        { studySessionsCount: (user.studySessionsCount || 0) + 1 },
        15,
        25
      );
      if (updated) onUserUpdate(updated);
    }
    await loadData();
  };

  const handleAddRevisionSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotCourse.trim() || !slotTopic.trim()) return;
    await saveRevisionSlot({
      id: `slot-${Date.now()}`,
      day: slotDay,
      timeRange: slotTime.trim() || '16:00 - 18:00',
      course: slotCourse.trim(),
      topic: slotTopic.trim(),
    });
    setSlotCourse('');
    setSlotTopic('');
    await loadData();
  };

  // Practice Exam handlers
  const startPracticeExam = () => {
    const allQs = notes.flatMap((n) => (n.quizzes || []).flatMap((q) => q.questions));
    const slice = allQs.slice(0, 10);
    if (slice.length === 0) return;
    setExamQuestions(slice);
    setExamIdx(0);
    setExamAnswers({});
    setExamResult(null);
    setExamSecondsLeft(Math.max(120, slice.length * 60));
    setExamRunning(true);
  };

  const submitPracticeExam = async () => {
    setExamRunning(false);
    if (examQuestions.length === 0) return;
    let correct = 0;
    examQuestions.forEach((q, idx) => {
      if (examAnswers[idx] === q.correctAnswerIndex) correct++;
    });
    const score = Math.round((correct / examQuestions.length) * 100);
    const pts = Math.round((score / 100) * 120);
    setExamResult({ score, correct, total: examQuestions.length });

    await saveQuizResult({
      id: `exam-${Date.now()}`,
      quizId: `practice-exam-${Date.now()}`,
      quizTitle: 'Timed Practice Exam Simulation',
      subject: university?.abbreviation || 'General',
      score,
      totalQuestions: examQuestions.length,
      pointsEarned: pts,
      completedAt: new Date().toISOString().split('T')[0],
      userAnswers: examQuestions.map((_, i) => examAnswers[i] ?? -1),
    });

    const updated = await recordUserActivity(
      user.id,
      'Completed Practice Exam',
      `Timed exam score: ${score}% (${correct}/${examQuestions.length})`,
      {
        quizzesCompleted: (user.quizzesCompleted || 0) + 1,
        quizzesAttempted: (user.quizzesAttempted || 0) + 1,
      },
      pts,
      60
    );
    if (updated) onUserUpdate(updated);
    await loadData();
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div id="learn-to-earn-module" className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto text-white">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-[#F5C518]/15 text-[#F5C518] border border-[#F5C518]/30">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-extrabold text-white">Learn to Earn Study Studio</h2>
              <span className="text-[10px] bg-[#F5C518]/20 text-[#F5C518] px-2 py-0.5 rounded-full font-bold">
                +50 to +200 Non-Withdrawable PTS / Quiz
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              Upload notes, review flashcards, ask the grounded AI Tutor, plan your revision timetable, take timed practice exams & earn ticket points.
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsUploading(!isUploading)}
          className="px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2 transition-all shadow-md shadow-[#F5C518]/20"
        >
          <Upload className="w-4 h-4" />
          <span>Upload Document (PDF / DOC)</span>
        </button>
      </div>

      {uploadStatus && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
          <span>{uploadStatus}</span>
          <button onClick={() => setUploadStatus(null)} className="text-[#9CA3AF] hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Module Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-[#0B0D11] p-1.5 rounded-xl border border-[#2A2E35]">
        {[
          { id: 'notes' as LteTab, label: `Notes (${notes.length})`, icon: BookOpen },
          { id: 'tutor' as LteTab, label: 'AI Tutor', icon: Bot },
          { id: 'flashcards' as LteTab, label: 'Flashcards', icon: Layers },
          { id: 'study-plan' as LteTab, label: 'Study Plan & Goals', icon: Calendar },
          { id: 'practice-exam' as LteTab, label: 'Practice Exam', icon: Timer },
          { id: 'quiz' as LteTab, label: activeQuiz ? 'Active Quiz' : 'Quiz', icon: Sparkles, disabled: !activeQuiz },
          { id: 'resources' as LteTab, label: 'Resources', icon: Library },
          { id: 'analytics' as LteTab, label: 'Analytics', icon: BarChart3 },
          { id: 'leaderboard' as LteTab, label: 'Leaderboard', icon: Trophy },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              disabled={tab.disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-[#141821] text-white border border-[#F5C518]/40 shadow-sm'
                  : 'text-[#9CA3AF] hover:text-white disabled:opacity-40'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#F5C518]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Upload Lecture Document Drawer */}
      {isUploading && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#F5C518]/40 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#F5C518]" />
                Upload PDF / Word Lecture Document
              </h3>
              <p className="text-[11px] text-[#9CA3AF]">
                The app evaluates document difficulty, generates a teaching summary, flashcards & quiz questions.
              </p>
            </div>
            <button onClick={() => setIsUploading(false)} className="text-xs text-[#9CA3AF] hover:text-white">
              Cancel
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0D11] border-2 border-dashed border-[#2A2E35] hover:border-[#F5C518]/50 transition-colors text-center relative">
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              onChange={handleFileUpload}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
            <div className="flex flex-col items-center gap-2 py-2">
              <div className="p-3 rounded-full bg-[#141821] text-[#F5C518] border border-[#2A2E35]">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-xs text-white font-bold">
                {uploadedFile ? uploadedFile.name : 'Click or Drag & Drop PDF / DOCX / TXT / MD Document'}
              </div>
              <p className="text-[10px] text-[#9CA3AF]">Real offline extraction for PDF, DOCX, TXT, MD (no fabricated text)</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#9CA3AF] font-semibold">Detected Document Difficulty:</span>
              <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] border ${getDifficultyBadge(fileDifficulty)}`}>
                {fileDifficulty}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#9CA3AF] font-semibold">Difficulty Selector:</span>
              <select
                value={fileDifficulty}
                onChange={(e) => setFileDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                className="bg-[#141821] border border-[#2A2E35] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#F5C518]"
              >
                <option value="Easy">Easy (50 PTS)</option>
                <option value="Medium">Medium (100 PTS)</option>
                <option value="Hard">Hard / Advanced (200 PTS)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[#9CA3AF] mb-1 font-semibold">Lecture / Document Title</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. CS402: Operating System Kernel Threads"
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#F5C518]"
              />
            </div>

            <div>
              <label className="block text-[#9CA3AF] mb-1 font-semibold">Department / Subject</label>
              <select
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#F5C518]"
              >
                <option value="Computer Science">Computer Science</option>
                <option value="Engineering">Engineering</option>
                <option value="Sciences">Sciences</option>
                <option value="Commercial">Commercial</option>
                <option value="Law">Law</option>
                <option value="Medicine">Medicine</option>
                <option value="Arts">Arts</option>
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[#9CA3AF] mb-1 font-semibold">Extracted Document Text / Notes Preview</label>
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={4}
              placeholder="Paste or review extracted lecture text..."
              className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white focus:outline-none focus:border-[#F5C518] font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="text-xs text-[#F5C518] font-bold">
              Potential Reward: +{getDifficultyPoints(fileDifficulty)} Non-Withdrawable PTS
            </div>

            <button
              onClick={handleCreateNoteAndQuiz}
              disabled={isGeneratingAi || !newTitle || !newContent}
              className="px-5 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-50"
            >
              {isGeneratingAi ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Analyzing Document & Generating Study Pack...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Summary, Flashcards & Quiz
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: NOTES LIBRARY */}
      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider">Saved Lecture Notes</h3>
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {notes.map((note) => {
                const isSelected = selectedNote?.id === note.id;
                return (
                  <div
                    key={note.id}
                    onClick={() => {
                      setSelectedNote(note);
                      setCardIdx(0);
                      setIsFlipped(false);
                    }}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#141821] border-[#F5C518] shadow-md shadow-[#F5C518]/10'
                        : 'bg-[#0B0D11] border-[#2A2E35] hover:bg-[#141821]/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-bold text-white line-clamp-1">{note.title}</h4>
                      <span className="text-[10px] bg-[#2A2E35] text-[#F5C518] px-1.5 py-0.5 rounded font-mono shrink-0">
                        {note.subject}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${getDifficultyBadge(
                          note.difficulty || 'Medium'
                        )}`}
                      >
                        {note.difficulty || 'Medium'} ({getDifficultyPoints(note.difficulty || 'Medium')} PTS)
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] line-clamp-2 mt-1.5 leading-relaxed">
                      {note.summary || note.content}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[#9CA3AF] mt-3 pt-2 border-t border-[#2A2E35]">
                      <span>Uploaded {note.uploadedAt}</span>
                      {note.quizzes && note.quizzes.length > 0 && (
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Quiz Ready
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {selectedNote ? (
              <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#2A2E35] pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] bg-[#F5C518]/15 text-[#F5C518] px-2 py-0.5 rounded font-bold uppercase">
                        {selectedNote.subject}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${getDifficultyBadge(
                          selectedNote.difficulty || 'Medium'
                        )}`}
                      >
                        {selectedNote.difficulty || 'Medium'} (+{getDifficultyPoints(selectedNote.difficulty || 'Medium')} PTS)
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white mt-1">{selectedNote.title}</h3>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setActiveTab('tutor')}
                      className="px-3 py-2 rounded-xl bg-[#0B0D11] border border-[#2A2E35] hover:border-[#F5C518]/40 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Bot className="w-3.5 h-3.5 text-[#F5C518]" />
                      Ask AI Tutor
                    </button>
                    {selectedNote.quizzes && selectedNote.quizzes.length > 0 && (
                      <button
                        onClick={() => startQuiz(selectedNote.quizzes![0])}
                        className="px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2 transition-all"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Take AI Quiz</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedNote.summary && (
                  <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#F5C518]/20 space-y-2">
                    <div className="text-xs font-bold text-[#F5C518] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Lecture Summary
                    </div>
                    <p className="text-xs text-[#9CA3AF] leading-relaxed">{selectedNote.summary}</p>
                  </div>
                )}

                {selectedNote.keyConcepts && (
                  <div>
                    <h4 className="text-xs font-bold text-[#9CA3AF] mb-2 uppercase tracking-wider">Key Concepts</h4>
                    <div className="flex flex-wrap gap-2">
                      {selectedNote.keyConcepts.map((concept, i) => (
                        <span key={i} className="text-xs bg-[#2A2E35] text-white px-3 py-1 rounded-lg border border-[#343A42]">
                          • {concept}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold text-[#9CA3AF] mb-2 uppercase tracking-wider">Full Lecture Text</h4>
                  <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs text-[#9CA3AF] leading-relaxed whitespace-pre-wrap font-mono max-h-80 overflow-y-auto">
                    {selectedNote.content}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-[#9CA3AF] bg-[#141821] rounded-2xl border border-[#2A2E35]">
                Select a lecture note from the library or upload a new PDF.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GROUNDED AI TUTOR */}
      {activeTab === 'tutor' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#F5C518]" />
              Context Grounding
            </h3>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              The AI Tutor answers strictly from your selected lecture note and your university’s verified knowledge documents, and tells you honestly if a topic isn’t covered.
            </p>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#9CA3AF]">Selected Note Context</label>
              <select
                value={selectedNote?.id || ''}
                onChange={(e) => setSelectedNote(notes.find((n) => n.id === e.target.value) || null)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F5C518]"
              >
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title} ({n.subject})
                  </option>
                ))}
              </select>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-[11px] text-[#9CA3AF]">
              University Knowledge Docs Indexed: <strong className="text-white">{knowledgeDocs.length}</strong>
            </div>
          </div>

          <div className="lg:col-span-2 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] flex flex-col h-[500px]">
            <div className="flex-1 overflow-y-auto space-y-3 pr-2">
              {tutorMessages.length === 0 ? (
                <div className="text-center py-14 space-y-2 text-xs text-[#9CA3AF]">
                  <Bot className="w-8 h-8 text-[#F5C518] mx-auto" />
                  <p className="text-white font-semibold">Ask any question about "{selectedNote?.title || 'your studies'}"</p>
                  <p>Example: "Explain the main concepts in simple terms with one worked example."</p>
                </div>
              ) : (
                tutorMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-lg p-3.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[#F5C518] text-[#0B0D11] font-semibold'
                          : 'bg-[#0B0D11] border border-[#2A2E35] text-gray-200'
                      }`}
                    >
                      {m.text}
                      {m.source && (
                        <div className="mt-2 pt-1.5 border-t border-[#2A2E35] text-[10px] text-[#F5C518]">
                          Source: {m.source}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {isTutorLoading && (
                <div className="text-xs text-[#9CA3AF] flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#F5C518]" /> Thinking from your notes...
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#2A2E35] flex gap-2">
              <input
                type="text"
                value={tutorQuestion}
                onChange={(e) => setTutorQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAskTutor()}
                placeholder="Ask a grounded study question..."
                className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#F5C518]"
              />
              <button
                onClick={handleAskTutor}
                disabled={isTutorLoading || !tutorQuestion.trim()}
                className="px-4 py-2 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Ask
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <div className="max-w-2xl mx-auto p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#F5C518]" />
                Interactive Flashcards
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                {selectedNote?.title || 'Select a note'} • Card {activeFlashcards.length > 0 ? cardIdx + 1 : 0} of{' '}
                {activeFlashcards.length}
              </p>
            </div>
            <div className="text-xs font-mono text-emerald-400">
              Mastered: {activeFlashcards.filter((c) => masteredIds.includes(c.id)).length}/{activeFlashcards.length}
            </div>
          </div>

          {activeFlashcards.length > 0 ? (
            <>
              <div
                onClick={() => setIsFlipped(!isFlipped)}
                className="min-h-[220px] p-6 rounded-2xl bg-[#0B0D11] border border-[#F5C518]/40 cursor-pointer flex flex-col items-center justify-center text-center space-y-3 transition-all hover:border-[#F5C518]"
              >
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#F5C518]">
                  {isFlipped ? 'Answer / Explanation' : 'Prompt / Concept (Click to Flip)'}
                </span>
                <p className="text-sm md:text-base font-semibold text-white leading-relaxed">
                  {isFlipped ? activeFlashcards[cardIdx]?.back : activeFlashcards[cardIdx]?.front}
                </p>
                <span className="text-[11px] text-[#9CA3AF] flex items-center gap-1">
                  <RotateCw className="w-3 h-3" /> Tap card to flip
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={() => {
                    setCardIdx((prev) => (prev - 1 + activeFlashcards.length) % activeFlashcards.length);
                    setIsFlipped(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs font-semibold text-white"
                >
                  Previous
                </button>

                <button
                  onClick={() => toggleMasteredCard(activeFlashcards[cardIdx].id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                    masteredIds.includes(activeFlashcards[cardIdx].id)
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0B0D11] border-[#2A2E35] text-[#9CA3AF]'
                  }`}
                >
                  {masteredIds.includes(activeFlashcards[cardIdx].id) ? '✓ Mastered' : 'Mark Mastered'}
                </button>

                <button
                  onClick={() => {
                    setCardIdx((prev) => (prev + 1) % activeFlashcards.length);
                    setIsFlipped(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold"
                >
                  Next Card
                </button>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-[#9CA3AF]">
              Select or upload a lecture note to study flashcards.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDY PLAN & GOALS */}
      {activeTab === 'study-plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Study Goals */}
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-[#F5C518]" />
              Weekly Study Goals
            </h3>
            <form onSubmit={handleAddStudyGoal} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <input
                type="text"
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Goal title (e.g. Finish Algorithms Ch. 4)"
                className="sm:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <input
                type="number"
                min="1"
                max="40"
                value={goalHours}
                onChange={(e) => setGoalHours(Number(e.target.value) || 1)}
                className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <button type="submit" className="px-3 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="space-y-2">
              {studyGoals.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No study goals saved yet. Add a target above.</p>
              ) : (
                studyGoals.map((g) => (
                  <div
                    key={g.id}
                    className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between gap-2 text-xs"
                  >
                    <button onClick={() => handleToggleGoal(g)} className="flex items-center gap-2 text-left">
                      <CheckCircle2 className={`w-4 h-4 ${g.completed ? 'text-emerald-400' : 'text-[#9CA3AF]'}`} />
                      <div>
                        <div className={`font-semibold ${g.completed ? 'line-through text-[#9CA3AF]' : 'text-white'}`}>
                          {g.title}
                        </div>
                        <div className="text-[10px] text-[#9CA3AF]">
                          Target: {g.targetHours}h • Due {g.deadline}
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={async () => {
                        await deleteStudyGoal(g.id);
                        loadData();
                      }}
                      className="p-1.5 text-[#9CA3AF] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Revision Timetable */}
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#F5C518]" />
              Personal Revision Timetable
            </h3>
            <form onSubmit={handleAddRevisionSlot} className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={slotDay}
                onChange={(e) => setSlotDay(e.target.value)}
                className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={slotTime}
                onChange={(e) => setSlotTime(e.target.value)}
                placeholder="16:00 - 18:00"
                className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                required
                value={slotCourse}
                onChange={(e) => setSlotCourse(e.target.value)}
                placeholder="Course code (e.g. COSC 301)"
                className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={slotTopic}
                  onChange={(e) => setSlotTopic(e.target.value)}
                  placeholder="Revision topic"
                  className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
                <button type="submit" className="px-3 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {revisionSlots.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No revision blocks scheduled yet.</p>
              ) : (
                revisionSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="text-[#F5C518] font-bold">{slot.day}</span>{' '}
                      <span className="text-[#9CA3AF] font-mono">({slot.timeRange})</span>
                      <div className="text-white font-semibold mt-0.5">
                        {slot.course} — {slot.topic}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await deleteRevisionSlot(slot.id);
                        loadData();
                      }}
                      className="p-1.5 text-[#9CA3AF] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TIMED PRACTICE EXAM */}
      {activeTab === 'practice-exam' && (
        <div className="max-w-2xl mx-auto p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-5">
          {!examRunning && !examResult && (
            <div className="text-center space-y-4 py-6">
              <Timer className="w-10 h-10 text-[#F5C518] mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-white">Timed Practice Exam Simulation</h3>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  Combines up to 10 questions across your study library with a live countdown timer and instant grading.
                </p>
              </div>
              <button
                onClick={startPracticeExam}
                disabled={notes.flatMap((n) => n.quizzes || []).length === 0}
                className="px-6 py-3 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs disabled:opacity-50"
              >
                Start Timed Practice Exam
              </button>
            </div>
          )}

          {examRunning && examQuestions[examIdx] && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#2A2E35] pb-3">
                <span className="text-xs font-bold text-[#F5C518]">
                  Question {examIdx + 1} / {examQuestions.length}
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#0B0D11] border border-[#F5C518]/40 text-xs font-mono font-bold text-[#F5C518]">
                  {formatSeconds(examSecondsLeft)}
                </span>
              </div>

              <div className="text-sm font-semibold text-white">{examQuestions[examIdx].question}</div>

              <div className="space-y-2">
                {examQuestions[examIdx].options.map((opt, idx) => (
                  <button
                    key={idx}
                    onClick={() => setExamAnswers((prev) => ({ ...prev, [examIdx]: idx }))}
                    className={`w-full p-3 rounded-xl border text-left text-xs ${
                      examAnswers[examIdx] === idx
                        ? 'bg-[#F5C518]/15 border-[#F5C518] text-[#F5C518] font-bold'
                        : 'bg-[#0B0D11] border-[#2A2E35] text-white'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}. {opt}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#2A2E35]">
                <button
                  disabled={examIdx === 0}
                  onClick={() => setExamIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs disabled:opacity-40"
                >
                  Previous
                </button>
                {examIdx + 1 < examQuestions.length ? (
                  <button
                    onClick={() => setExamIdx((i) => i + 1)}
                    className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    onClick={submitPracticeExam}
                    className="px-5 py-2 rounded-xl bg-emerald-500 text-[#0B0D11] font-bold text-xs"
                  >
                    Submit Exam
                  </button>
                )}
              </div>
            </div>
          )}

          {examResult && (
            <div className="text-center space-y-4 py-6">
              <Award className="w-10 h-10 text-[#F5C518] mx-auto" />
              <h3 className="text-xl font-bold text-white">Practice Exam Score: {examResult.score}%</h3>
              <p className="text-xs text-[#9CA3AF]">
                {examResult.correct} out of {examResult.total} correct
              </p>
              <button
                onClick={startPracticeExam}
                className="px-5 py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs"
              >
                Retake Practice Exam
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: ACTIVE QUIZ RUNNER */}
      {activeTab === 'quiz' && activeQuiz && (
        <div className="max-w-2xl mx-auto p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-6">
          {showTeachingSummary ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#2A2E35] pb-4">
                <div>
                  <span className="text-[10px] bg-[#F5C518]/15 text-[#F5C518] px-2.5 py-0.5 rounded font-bold uppercase flex items-center gap-1.5 w-fit">
                    <BookOpen className="w-3.5 h-3.5" />
                    Pre-Quiz Teaching Lesson
                  </span>
                  <h3 className="text-lg font-bold text-white mt-1.5">{activeQuiz.title}</h3>
                </div>
                <div className="text-xs font-mono font-bold text-[#F5C518] bg-[#0B0D11] px-3.5 py-1.5 rounded-xl border border-[#2A2E35]">
                  +{activeQuiz.pointsValue} PTS
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
                <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Document Analysis & Scope ("What it Entails")
                </h4>
                <p className="text-xs text-[#9CA3AF] leading-relaxed">
                  {selectedNote?.summary ||
                    `This lesson covers core principles in ${activeQuiz.subject}. Review the key concepts below before attempting the quiz.`}
                </p>
              </div>

              {selectedNote?.keyConcepts && selectedNote.keyConcepts.length > 0 && (
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-blue-500/30 space-y-2">
                  <h4 className="text-xs font-bold text-blue-400 uppercase tracking-wider">Quick Teaching Summary</h4>
                  <div className="space-y-1.5 text-xs text-gray-300">
                    {selectedNote.keyConcepts.map((c, idx) => (
                      <div key={idx}>• {c}</div>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => setShowTeachingSummary(false)}
                className="w-full py-3.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-extrabold text-xs flex items-center justify-center gap-2 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start AI Quiz (+{activeQuiz.pointsValue} PTS)</span>
              </button>
            </div>
          ) : !quizFinished ? (
            <>
              <div className="flex items-center justify-between border-b border-[#2A2E35] pb-4">
                <div>
                  <span className="text-[10px] bg-[#F5C518]/15 text-[#F5C518] px-2.5 py-0.5 rounded font-bold uppercase">
                    Question {currentQuestionIdx + 1} of {activeQuiz.questions.length}
                  </span>
                  <h3 className="text-sm font-bold text-white mt-1">{activeQuiz.title}</h3>
                </div>
                <div className="text-xs font-mono font-bold text-[#F5C518] bg-[#0B0D11] px-3 py-1 rounded-xl border border-[#2A2E35]">
                  +{activeQuiz.pointsValue} PTS
                </div>
              </div>

              <div className="text-sm font-semibold text-white leading-relaxed">
                {activeQuiz.questions[currentQuestionIdx].question}
              </div>

              <div className="space-y-3">
                {activeQuiz.questions[currentQuestionIdx].options.map((opt, idx) => {
                  const isSelected = selectedAnswer === idx;
                  const isCorrect = idx === activeQuiz.questions[currentQuestionIdx].correctAnswerIndex;
                  let btnStyle = 'bg-[#0B0D11] border-[#2A2E35] text-white hover:border-[#F5C518]/50';
                  if (isSelected) btnStyle = 'bg-[#F5C518]/15 border-[#F5C518] text-[#F5C518]';
                  if (showExplanation) {
                    if (isCorrect) btnStyle = 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold';
                    else if (isSelected && !isCorrect) btnStyle = 'bg-red-500/20 border-red-500 text-red-300';
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelectOption(idx)}
                      className={`w-full p-3.5 rounded-xl border text-xs text-left transition-all flex items-center justify-between ${btnStyle}`}
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg bg-[#141821] border border-[#2A2E35] flex items-center justify-center font-bold text-[11px] shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </span>
                      {showExplanation && isCorrect && <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />}
                      {showExplanation && isSelected && !isCorrect && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {showExplanation && (
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-blue-500/30 text-xs text-blue-300 leading-relaxed space-y-1">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#F5C518]" /> Explanation
                  </div>
                  <p>{activeQuiz.questions[currentQuestionIdx].explanation}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-[#2A2E35]">
                <span className="text-xs text-[#9CA3AF]">Select an answer to proceed</span>
                {!showExplanation ? (
                  <button
                    onClick={handleConfirmAnswer}
                    disabled={selectedAnswer === null}
                    className="px-5 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs disabled:opacity-40"
                  >
                    Confirm Answer
                  </button>
                ) : (
                  <button
                    onClick={handleNextQuestion}
                    className="px-5 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center gap-2"
                  >
                    <span>{currentQuestionIdx + 1 < activeQuiz.questions.length ? 'Next Question' : 'View Results'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-6 space-y-5">
              <div className="w-16 h-16 rounded-full bg-[#F5C518]/20 border border-[#F5C518] text-[#F5C518] flex items-center justify-center mx-auto">
                <Award className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Quiz Completed!</h3>
                <p className="text-xs text-[#9CA3AF] mt-1">{activeQuiz.title}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] grid grid-cols-2 gap-4 max-w-sm mx-auto">
                <div>
                  <div className="text-2xl font-black text-white font-mono">{quizScoreResult?.score}%</div>
                  <div className="text-[11px] text-[#9CA3AF]">Final Score</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-[#F5C518] font-mono">+{quizScoreResult?.pointsEarned}</div>
                  <div className="text-[11px] text-[#9CA3AF]">PTS Earned</div>
                </div>
              </div>
              <div className="flex justify-center gap-3 pt-2">
                <button onClick={() => setActiveTab('notes')} className="px-5 py-2.5 rounded-xl bg-[#2A2E35] text-white font-semibold text-xs">
                  Back to Notes
                </button>
                <button onClick={() => startQuiz(activeQuiz)} className="px-5 py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs">
                  Retake Quiz
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: CURATED STUDY RESOURCES */}
      {activeTab === 'resources' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Library className="w-4 h-4 text-[#F5C518]" />
                {university?.abbreviation || 'University'} Academic Study Resources
              </h3>
              <p className="text-xs text-[#9CA3AF]">Indexed handbooks, course outlines, and study guides available offline.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {knowledgeDocs
              .filter((d) =>
                ['Academic PDFs', 'Courses', 'Student Handbook', 'Academic Calendar', 'Career Resources'].includes(d.category)
              )
              .map((doc) => (
                <div key={doc.id} className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] bg-[#F5C518]/15 text-[#F5C518] font-bold">{doc.category}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        doc.reviewStatus === 'Verified'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {doc.reviewStatus} • {doc.academicSession}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-white">{doc.title}</h4>
                  <p className="text-[11px] text-[#9CA3AF] leading-relaxed">{doc.summary}</p>
                  <div className="text-[10px] text-[#9CA3AF]">Source: {doc.source}</div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 8: ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <h3 className="text-sm font-bold text-white">Quiz Completion & Score History</h3>
          {quizResultsHistory.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#9CA3AF]">
              No quiz attempts recorded yet. Take a quiz to see your learning curve here.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={quizResultsHistory.map((r, i) => ({ name: `Quiz ${i + 1}`, score: r.score }))}>
                    <XAxis dataKey="name" stroke="#9CA3AF" fontSize={11} />
                    <YAxis stroke="#9CA3AF" fontSize={11} domain={[0, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: '#0B0D11', borderColor: '#2A2E35', borderRadius: '8px' }} />
                    <Bar dataKey="score" fill="#F5C518" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {quizResultsHistory.map((res) => (
                  <div key={res.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-white">{res.quizTitle}</div>
                      <div className="text-[10px] text-[#9CA3AF]">
                        {res.completedAt} • {res.subject}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-emerald-400">{res.score}% Score</div>
                      <div className="text-[10px] text-[#F5C518] font-mono">+{res.pointsEarned} PTS</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 9: LEADERBOARD */}
      {activeTab === 'leaderboard' && (() => {
        const currentUserIndex = leaderboardUsers.findIndex(
          (u) => u.id === user.id || u.regNumber === user.regNumber
        );
        const userRankText = currentUserIndex !== -1 ? `#${currentUserIndex + 1}` : 'Unranked (0 PTS)';

        return (
          <div className="p-6 rounded-[24px] bg-[#141821] border border-[#2A2E35] space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#F5C518]" />
                  Campus Academic Leaderboard
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  Ranked by earned points, completed quizzes, courses, and active study streak.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#F5C518] bg-[#0B0D11] px-4 py-2 rounded-xl border border-[#2A2E35]">
                <Medal className="w-4 h-4 text-[#F5C518]" />
                Your Rank: {userRankText} ({user.points.toLocaleString()} PTS)
              </div>
            </div>

            {leaderboardUsers.length === 0 ? (
              <div className="p-12 text-center rounded-[20px] bg-[#0B0D11] border border-[#2A2E35] space-y-4">
                <Trophy className="w-8 h-8 text-[#F5C518] mx-auto" />
                <div>
                  <h4 className="text-sm font-bold text-white">No Ranked Students Yet</h4>
                  <p className="text-xs text-[#9CA3AF] max-w-md mx-auto mt-1">
                    Complete quizzes or practice exams in Learn to Earn to appear on the leaderboard.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('notes')}
                  className="px-6 py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs"
                >
                  Start Practice Quiz Now
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {leaderboardUsers.map((student, idx) => {
                  const rank = idx + 1;
                  const isUser = student.id === user.id || student.regNumber === user.regNumber;
                  return (
                    <div
                      key={student.id}
                      className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                        isUser ? 'bg-[#0B0D11] border-[#F5C518]' : 'bg-[#0B0D11] border-[#2A2E35]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#F5C518]/15 text-[#F5C518] flex items-center justify-center font-bold font-mono">
                          #{rank}
                        </div>
                        <div>
                          <div className="font-bold text-white">
                            {student.name} {isUser && '(You)'}
                          </div>
                          <div className="text-[10px] text-[#9CA3AF] flex flex-wrap gap-2">
                            <span>{student.major}</span>
                            <span>• {student.quizzesCompleted || 0} Quizzes</span>
                            <span>• {student.completedCoursesCount || 0} Courses</span>
                            <span>• Last active: {student.lastActivityDate || student.lastLogin.split('T')[0]}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5">
                        <div className="flex items-center gap-1 text-orange-400 font-bold font-mono">
                          <Flame className="w-3.5 h-3.5" />
                          <span>{student.streakDays || 0}d</span>
                        </div>
                        <div className="font-extrabold font-mono text-[#F5C518]">
                          {(student.points || 0).toLocaleString()} PTS
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
