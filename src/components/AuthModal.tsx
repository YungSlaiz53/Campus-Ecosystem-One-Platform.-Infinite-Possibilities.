import React, { useEffect, useState } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  Wrench,
  GraduationCap,
  ArrowRight,
  Clock,
  UserPlus,
  Building2,
  X,
} from 'lucide-react';
import type { University, UserProfile } from '../types';
import {
  registerStudent,
  registerStaff,
  loginUser,
  getUniversities,
} from '../services/db';
import { setActiveUniversityId, getActiveUniversityId } from '../services/apiClient';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: UserProfile) => void;
  defaultTab?: 'login' | 'register' | 'maint';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  defaultTab = 'register',
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'maint'>(defaultTab);
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUniId, setSelectedUniId] = useState<string>(getActiveUniversityId());

  // Registration State
  const [regRole, setRegRole] = useState<'student' | 'lecturer'>('student');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regFaculty, setRegFaculty] = useState('');
  const [regDepartment, setRegDepartment] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regExternalAiConsent, setRegExternalAiConsent] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Login State
  const [loginRegNumber, setLoginRegNumber] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Staff State
  const [staffMode, setStaffMode] = useState<'register' | 'login'>('register');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRegNumber, setStaffRegNumber] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffConfirmPassword, setStaffConfirmPassword] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(defaultTab);
    setErrorMsg('');
    setSuccessMsg('');

    getUniversities().then((list) => {
      setUniversities(list);
      if (list.length > 0 && !list.some((u) => u.id === selectedUniId)) {
        setSelectedUniId(list[0].id);
      }
    });
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  const selectedUniversity = universities.find((u) => u.id === selectedUniId) || universities[0];

  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: 'None', color: 'bg-[#2A2E35]' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Za-z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (pass.length >= 12 && /[^A-Za-z0-9]/.test(pass)) score += 1;
    if (score <= 1) return { score, label: 'Weak (8+ chars, letters & numbers)', color: 'bg-red-500' };
    if (score === 2) return { score, label: 'Medium', color: 'bg-amber-500' };
    return { score: Math.min(3, score), label: 'Strong', color: 'bg-emerald-500' };
  };

  const passStrength = getPasswordStrength(regPassword);

  const handleUniChange = (id: string) => {
    setSelectedUniId(id);
    setActiveUniversityId(id);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!regName.trim() || !regNumber.trim()) {
      setErrorMsg('Full name and Registration / Staff ID are required.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/[0-9]/.test(regPassword) || /\s/.test(regPassword)) {
      setErrorMsg('Password must be at least 8 characters with letters and numbers (no spaces).');
      return;
    }

    try {
      setIsLoading(true);
      const newUser = await registerStudent(regName.trim(), regNumber.trim().toUpperCase(), regPassword, {
        universityId: selectedUniId,
        email: regEmail.trim() || undefined,
        faculty: regFaculty || selectedUniversity?.faculties?.[0] || '',
        department: regDepartment || selectedUniversity?.departments?.[0] || '',
        major: regDepartment || selectedUniversity?.departments?.[0] || 'General Studies',
        year: regRole === 'lecturer' ? 'Faculty / Lecturer' : 'Year 1',
        role: regRole,
        externalAiConsent: regExternalAiConsent,
      });
      setSuccessMsg('Account created securely with zero-baseline progress.');
      setTimeout(() => {
        onLoginSuccess(newUser);
        onClose();
      }, 600);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!loginRegNumber.trim() || !loginPassword) {
      setErrorMsg('Please enter your ID number and password.');
      return;
    }

    try {
      setIsLoading(true);
      const user = await loginUser(loginRegNumber.trim().toUpperCase(), loginPassword, selectedUniId);
      setSuccessMsg(`Welcome back, ${user.name}!`);
      setTimeout(() => {
        onLoginSuccess(user);
        onClose();
      }, 500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStaffRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (staffPassword !== staffConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      setIsLoading(true);
      await registerStaff(
        staffName.trim(),
        staffRegNumber.trim().toUpperCase(),
        staffPassword,
        selectedUniId,
        staffEmail.trim() || undefined
      );
      setSuccessMsg('Staff account submitted and pending administrator approval.');
      setStaffMode('login');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Staff registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMaintLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setIsLoading(true);
      const user = await loginUser(staffRegNumber.trim().toUpperCase(), staffPassword, selectedUniId);
      setSuccessMsg(`Staff Access Granted: ${user.name}`);
      setTimeout(() => {
        onLoginSuccess(user);
        onClose();
      }, 500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Staff login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-lg bg-[#141821] border border-[#2A2E35] rounded-[24px] shadow-2xl overflow-hidden text-white relative">
        <div className="p-5 bg-[#0B0D11] border-b border-[#2A2E35] relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-[#9CA3AF] hover:text-white rounded-lg hover:bg-[#1E2330] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="text-center">
            <div className="w-11 h-11 bg-[#F5C518] rounded-2xl mx-auto flex items-center justify-center text-[#0B0D11] font-black text-xl shadow-lg shadow-[#F5C518]/20 mb-2">
              CE
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              Campus <span className="text-[#F5C518]">Ecosystem</span>
            </h2>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 font-mono uppercase tracking-widest">
              {selectedUniversity ? `${selectedUniversity.abbreviation} • ${selectedUniversity.city}` : 'Universal Campus Portal'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 mt-4 bg-[#141821] p-1 rounded-xl border border-[#2A2E35]">
            <button
              type="button"
              onClick={() => { setTab('register'); setErrorMsg(''); setSuccessMsg(''); }}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                tab === 'register' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register</span>
            </button>
            <button
              type="button"
              onClick={() => { setTab('login'); setErrorMsg(''); setSuccessMsg(''); }}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                tab === 'login' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Login</span>
            </button>
            <button
              type="button"
              onClick={() => { setTab('maint'); setErrorMsg(''); setSuccessMsg(''); }}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                tab === 'maint' ? 'bg-amber-500 text-white' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Staff</span>
            </button>
          </div>
        </div>

        <div className="p-6 pt-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* University Tenant Selector */}
          <div>
            <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#F5C518]" /> University / Institution
            </label>
            <select
              value={selectedUniId}
              onChange={(e) => handleUniChange(e.target.value)}
              className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F5C518]"
            >
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.abbreviation}) — {u.city}, {u.country}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-2 gap-2 bg-[#0B0D11] p-1 rounded-xl border border-[#2A2E35]">
                <button
                  type="button"
                  onClick={() => setRegRole('student')}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    regRole === 'student' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF]'
                  }`}
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => setRegRole('lecturer')}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    regRole === 'lecturer' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF]'
                  }`}
                >
                  Lecturer
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F5C518]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">
                    {regRole === 'lecturer' ? 'Staff ID *' : 'Registration / Student ID *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={regRole === 'lecturer' ? 'LEC-1042' : 'U22CS1045'}
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#F5C518]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Faculty</label>
                  <input
                    type="text"
                    list="faculty-options"
                    placeholder={selectedUniversity?.faculties?.[0] || 'Faculty'}
                    value={regFaculty}
                    onChange={(e) => setRegFaculty(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <datalist id="faculty-options">
                    {(selectedUniversity?.faculties || []).map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Department</label>
                  <input
                    type="text"
                    list="dept-options"
                    placeholder={selectedUniversity?.departments?.[0] || 'Department'}
                    value={regDepartment}
                    onChange={(e) => setRegDepartment(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <datalist id="dept-options">
                    {(selectedUniversity?.departments || []).map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Institutional Email (Optional)</label>
                <input
                  type="email"
                  placeholder={selectedUniversity?.emailDomain ? `name@${selectedUniversity.emailDomain}` : 'student@university.edu'}
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Password *</label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      placeholder="8+ chars (letters & numbers)"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-3 pr-9 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-2.5 top-2 text-[#9CA3AF] hover:text-white cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] uppercase mb-1">Confirm Password *</label>
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    placeholder="Repeat password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {regPassword && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full bg-[#0B0D11] rounded-full overflow-hidden">
                    <div className={`h-full transition-all ${passStrength.color}`} style={{ width: `${(passStrength.score / 3) * 100}%` }} />
                  </div>
                  <p className="text-[10px] text-[#9CA3AF]">
                    Strength: <span className="font-bold text-white">{passStrength.label}</span>
                  </p>
                </div>
              )}

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-[11px] text-[#9CA3AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={regExternalAiConsent}
                  onChange={(e) => setRegExternalAiConsent(e.target.checked)}
                  className="mt-0.5 accent-[#F5C518]"
                />
                <span>
                  <strong className="text-white">Optional External AI Consent:</strong> Allow prompts to use external Gemini cloud AI when local Ollama/Python models are offline. Leave unchecked for strict local/offline-only mode.
                </span>
              </label>

              <div className="p-2.5 bg-[#0B0D11] rounded-xl border border-[#2A2E35] text-[10px] text-[#9CA3AF] flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#F5C518] shrink-0" />
                <span>Fresh profile starts at 0.00 CGPA, 0 Points, Level 1, and hashed server credentials.</span>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isLoading ? 'Creating Account...' : 'Create Campus Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] uppercase tracking-wider mb-1">
                  Registration / ID Number
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="Enter your registration or ID number"
                    value={loginRegNumber}
                    onChange={(e) => setLoginRegNumber(e.target.value.toUpperCase())}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-3" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-10 pr-10 py-2.5 text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-3 text-[#9CA3AF] hover:text-white cursor-pointer"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isLoading ? 'Signing in...' : 'Sign In to Campus Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {tab === 'maint' && (
            <div className="space-y-4">
              <div className="flex bg-[#0B0D11] p-1 rounded-xl border border-[#2A2E35]">
                <button
                  type="button"
                  onClick={() => { setStaffMode('register'); setErrorMsg(''); setSuccessMsg(''); }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                    staffMode === 'register' ? 'bg-amber-500 text-[#0B0D11]' : 'text-[#9CA3AF]'
                  }`}
                >
                  Register Staff
                </button>
                <button
                  type="button"
                  onClick={() => { setStaffMode('login'); setErrorMsg(''); setSuccessMsg(''); }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                    staffMode === 'login' ? 'bg-amber-500 text-[#0B0D11]' : 'text-[#9CA3AF]'
                  }`}
                >
                  Staff Login
                </button>
              </div>

              {staffMode === 'register' ? (
                <form onSubmit={handleStaffRegister} className="space-y-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-start gap-2">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Maintenance staff accounts require University Administrator approval before first login.</span>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Staff Full Name"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Staff ID Number"
                      value={staffRegNumber}
                      onChange={(e) => setStaffRegNumber(e.target.value.toUpperCase())}
                      className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                    />
                    <input
                      type="email"
                      placeholder="Staff Email"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      required
                      placeholder="Password (8+ chars)"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                    <input
                      type="password"
                      required
                      placeholder="Confirm Password"
                      value={staffConfirmPassword}
                      onChange={(e) => setStaffConfirmPassword(e.target.value)}
                      className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-bold text-sm cursor-pointer"
                  >
                    {isLoading ? 'Submitting...' : 'Submit Staff Registration'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMaintLogin} className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="Staff ID Number"
                    value={staffRegNumber}
                    onChange={(e) => setStaffRegNumber(e.target.value.toUpperCase())}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Password"
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-bold text-sm cursor-pointer"
                  >
                    {isLoading ? 'Authenticating...' : 'Sign In as Maintenance Staff'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
