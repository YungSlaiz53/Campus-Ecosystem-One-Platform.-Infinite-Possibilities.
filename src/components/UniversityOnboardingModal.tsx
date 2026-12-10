import React, { useState } from 'react';
import {
  Building2,
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Globe,
  MapPin,
  BookOpen,
  ShieldCheck,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CampusPlaceCategory, University } from '../types';
import { apiFetch } from '../services/apiClient';
import { saveUniversityLocally, syncCampusDataFromServer } from '../services/db';

interface UniversityOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOnboarded: (university: University) => void;
}

const STEPS = [
  'Identity',
  'Region & Locale',
  'Branding',
  'Faculties & Depts',
  'Courses & Calendar',
  'Campus Map',
  'Knowledge Seed',
  'University Admin',
  'Review & Launch',
];

export const UniversityOnboardingModal: React.FC<UniversityOnboardingModalProps> = ({
  isOpen,
  onClose,
  onOnboarded,
}) => {
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Identity
  const [name, setName] = useState('');
  const [abbreviation, setAbbreviation] = useState('');
  const [emailDomain, setEmailDomain] = useState('');
  const [website, setWebsite] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Step 2: Region
  const [country, setCountry] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [currency, setCurrency] = useState('USD');

  // Step 3: Branding
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');

  // Step 4: Faculties & Departments
  const [facultiesText, setFacultiesText] = useState('Engineering, Sciences, Humanities, Business');
  const [departmentsText, setDepartmentsText] = useState('Computer Science, Electrical Engineering, Mathematics');

  // Step 5: Courses & Calendar
  const [coursesText, setCoursesText] = useState('CS 101, MATH 101, ENG 101');
  const [academicCalendarSummary, setAcademicCalendarSummary] = useState(
    'Two-semester academic calendar (Fall & Spring).'
  );
  const [announcementSourcesText, setAnnouncementSourcesText] = useState('Office of the Registrar, Student Affairs');

  // Step 6: Map Config & Initial Places
  const [centerLat, setCenterLat] = useState('51.5246');
  const [centerLng, setCenterLng] = useState('-0.1340');
  const [defaultZoom, setDefaultZoom] = useState('16');
  const [campusBoundsLabel, setCampusBoundsLabel] = useState('Main Campus');
  const [initialLocations, setInitialLocations] = useState<
    Array<{
      name: string;
      code: string;
      category: CampusPlaceCategory;
      latitude: string;
      longitude: string;
      accessibility: string;
      openingHours: string;
    }>
  >([
    {
      name: 'Main Senate & Registry Building',
      code: 'REG',
      category: 'Admin',
      latitude: '51.5246',
      longitude: '-0.1340',
      accessibility: 'Step-free ramp and elevator',
      openingHours: '8:00 AM - 5:00 PM',
    },
  ]);

  // Step 7: Knowledge Seed
  const [kbTitle, setKbTitle] = useState('Student Orientation & Campus Rules');
  const [kbContent, setKbContent] = useState(
    'Welcome to campus. All official notices are verified by the University Registry.'
  );

  // Step 8: Optional University Admin
  const [adminFullName, setAdminFullName] = useState('');
  const [adminRegNumber, setAdminRegNumber] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  if (!isOpen) return null;

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    setError('');
    if (!name.trim() || !abbreviation.trim() || !country.trim() || !city.trim()) {
      setError('University name, abbreviation, country, and city are required.');
      setStep(0);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        abbreviation: abbreviation.trim().toUpperCase(),
        emailDomain: emailDomain.trim(),
        website: website.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        country: country.trim(),
        region: region.trim() || city.trim(),
        city: city.trim(),
        address: address.trim() || `${name.trim()}, ${city.trim()}, ${country.trim()}`,
        timezone: timezone.trim() || 'UTC',
        currency: currency.trim() || 'USD',
        logo: logoDataUrl || undefined,
        faculties: facultiesText.split(',').map((s) => s.trim()).filter(Boolean),
        departments: departmentsText.split(',').map((s) => s.trim()).filter(Boolean),
        courses: coursesText.split(',').map((s) => s.trim()).filter(Boolean),
        academicCalendarSummary,
        announcementSources: announcementSourcesText.split(',').map((s) => s.trim()).filter(Boolean),
        mapConfig: {
          centerLat: Number(centerLat) || 0,
          centerLng: Number(centerLng) || 0,
          defaultZoom: Number(defaultZoom) || 16,
          campusBoundsLabel,
        },
        initialLocations: initialLocations
          .filter((l) => l.name.trim() && Number.isFinite(Number(l.latitude)) && Number.isFinite(Number(l.longitude)))
          .map((l) => ({
            ...l,
            latitude: Number(l.latitude),
            longitude: Number(l.longitude),
            isLandmark: true,
          })),
        initialKnowledge:
          kbTitle.trim() && kbContent.trim()
            ? [{ title: kbTitle.trim(), content: kbContent.trim(), category: 'Student Handbook' }]
            : [],
        initialAdmin:
          adminFullName.trim() && adminRegNumber.trim() && adminPassword
            ? {
                fullName: adminFullName.trim(),
                regNumber: adminRegNumber.trim().toUpperCase(),
                email: adminEmail.trim(),
                password: adminPassword,
              }
            : undefined,
      };

      const res = await apiFetch<{ university: University }>('/api/universities/onboard', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      await saveUniversityLocally(res.university);
      await syncCampusDataFromServer(res.university.id);
      onOnboarded(res.university);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to onboard university.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#141821] border border-[#2A2E35] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 bg-[#0B0D11] border-b border-[#2A2E35] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#F5C518]" />
              Universal University Onboarding Wizard
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Step {step + 1} of {STEPS.length}: {STEPS[step]} — Zero code edits required
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#9CA3AF] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Pills */}
        <div className="px-6 py-2.5 bg-[#0B0D11]/60 border-b border-[#2A2E35] flex gap-1.5 overflow-x-auto">
          {STEPS.map((label, idx) => (
            <button
              type="button"
              key={label}
              onClick={() => setStep(idx)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                idx === step
                  ? 'bg-[#F5C518] text-[#0B0D11]'
                  : idx < step
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-[#141821] text-[#9CA3AF] border border-[#2A2E35]'
              }`}
            >
              {idx + 1}. {label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {error}
            </div>
          )}

          {step === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#D1D5DB]">University Full Name *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., University College London"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Abbreviation *</label>
                <input
                  value={abbreviation}
                  onChange={(e) => setAbbreviation(e.target.value.toUpperCase())}
                  placeholder="e.g., UCL"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Institutional Email Domain</label>
                <input
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  placeholder="e.g., ucl.ac.uk"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Official Website</label>
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Registry / Support Email</label>
                <input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="registry@university.edu"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB] flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#F5C518]" /> Country *
                </label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g., United Kingdom"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">City *</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., London"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">State / Region</label>
                <input
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="e.g., Greater London"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Campus Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Timezone</label>
                <input
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Europe/London"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Local Currency Code</label>
                <input
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  placeholder="GBP / USD / NGN"
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                <label className="text-xs font-semibold text-[#D1D5DB] flex items-center gap-1.5 mb-2">
                  <ImageIcon className="w-4 h-4 text-[#F5C518]" /> University Emblem / Logo (Optional)
                </label>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="text-xs text-[#9CA3AF]" />
                {logoDataUrl && (
                  <img src={logoDataUrl} alt="University Logo Preview" className="mt-3 h-16 w-16 object-contain rounded-lg border border-[#2A2E35]" />
                )}
              </div>
              <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs text-[#9CA3AF]">
                Theme automatically inherits Campus Ecosystem’s Obsidian & Cyber Gold high-contrast layout and shows your university’s name, abbreviation, and emblem in the header and welcome screen.
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Faculties / Schools (comma-separated)</label>
                <textarea
                  rows={3}
                  value={facultiesText}
                  onChange={(e) => setFacultiesText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Academic Departments (comma-separated)</label>
                <textarea
                  rows={3}
                  value={departmentsText}
                  onChange={(e) => setDepartmentsText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Initial Course Codes (comma-separated)</label>
                <input
                  value={coursesText}
                  onChange={(e) => setCoursesText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Academic Calendar Summary</label>
                <textarea
                  rows={2}
                  value={academicCalendarSummary}
                  onChange={(e) => setAcademicCalendarSummary(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Official Announcement Sources</label>
                <input
                  value={announcementSourcesText}
                  onChange={(e) => setAnnouncementSourcesText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#D1D5DB]">Map Center Latitude</label>
                  <input
                    value={centerLat}
                    onChange={(e) => setCenterLat(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#D1D5DB]">Map Center Longitude</label>
                  <input
                    value={centerLng}
                    onChange={(e) => setCenterLng(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#D1D5DB]">Default Zoom</label>
                  <input
                    value={defaultZoom}
                    onChange={(e) => setDefaultZoom(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Campus Area Label</label>
                <input
                  value={campusBoundsLabel}
                  onChange={(e) => setCampusBoundsLabel(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F5C518] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> Initial Campus Places
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setInitialLocations((prev) => [
                        ...prev,
                        {
                          name: '',
                          code: 'LOC',
                          category: 'Library',
                          latitude: centerLat,
                          longitude: centerLng,
                          accessibility: 'Accessible entrance',
                          openingHours: '8:00 AM - 8:00 PM',
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#1E2330] text-xs font-semibold text-[#F5C518] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Place
                  </button>
                </div>

                {initialLocations.map((loc, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      value={loc.name}
                      onChange={(e) =>
                        setInitialLocations((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      placeholder="Place name"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded bg-[#141821] border border-[#2A2E35] text-xs text-white"
                    />
                    <input
                      value={loc.latitude}
                      onChange={(e) =>
                        setInitialLocations((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, latitude: e.target.value } : x))
                        )
                      }
                      placeholder="Latitude"
                      className="px-2.5 py-1.5 rounded bg-[#141821] border border-[#2A2E35] text-xs text-white"
                    />
                    <div className="flex gap-1">
                      <input
                        value={loc.longitude}
                        onChange={(e) =>
                          setInitialLocations((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, longitude: e.target.value } : x))
                          )
                        }
                        placeholder="Longitude"
                        className="w-full px-2.5 py-1.5 rounded bg-[#141821] border border-[#2A2E35] text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setInitialLocations((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-400 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <p className="text-xs text-[#9CA3AF] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#F5C518]" /> Seed initial verified handbook or orientation knowledge for this university.
              </p>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Document Title</label>
                <input
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Content</label>
                <textarea
                  rows={5}
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <p className="text-xs text-[#9CA3AF] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#F5C518]" /> Optionally provision a dedicated University Administrator account scoped to {abbreviation || 'this university'}.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Admin Full Name"
                  className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
                <input
                  value={adminRegNumber}
                  onChange={(e) => setAdminRegNumber(e.target.value.toUpperCase())}
                  placeholder="Admin ID (e.g. UCL-ADMIN1)"
                  className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
                <input
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Admin Email"
                  className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Strong Password (8+ chars, letters & numbers)"
                  className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-sm text-white"
                />
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2 text-xs text-[#D1D5DB]">
              <p className="text-sm font-bold text-[#F5C518]">Ready to Launch University Tenant</p>
              <p><strong className="text-white">Institution:</strong> {name || '—'} ({abbreviation || '—'})</p>
              <p><strong className="text-white">Location:</strong> {city || '—'}, {country || '—'} ({timezone})</p>
              <p><strong className="text-white">Map Center:</strong> {centerLat}, {centerLng}</p>
              <p><strong className="text-white">Initial Places:</strong> {initialLocations.filter((l) => l.name.trim()).length}</p>
              <p><strong className="text-white">Faculties:</strong> {facultiesText}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#0B0D11] border-t border-[#2A2E35] flex items-center justify-between">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2 rounded-lg border border-[#2A2E35] text-xs font-semibold text-[#D1D5DB] disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="px-4 py-2 rounded-lg bg-[#F5C518] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              Next <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Provisioning...' : 'Activate University'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
