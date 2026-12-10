import { KnowledgeDocument } from '../types';

export const ABU_UNIVERSITY_ID = 'univ-abu-zaria';

export const INITIAL_ABU_KNOWLEDGE: KnowledgeDocument[] = [
  {
    id: 'abu-doc-001',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'ABU Student Handbook & General Academic Regulations',
    category: 'Student Handbook',
    fileType: 'PDF',
    content: `AHMADU BELLO UNIVERSITY, ZARIA - OFFICE OF THE REGISTRAR
ACADEMIC REGULATIONS AND STUDENT HANDBOOK SUMMARY

1. COURSE REGISTRATION & CREDIT LOAD:
- Minimum credit load per semester: 15 Credits. Maximum credit load per semester: 24 Credits.
- Late registration attracts a fine or deferment of admission if not completed within 2 weeks of semester commencement.
- Course add/drop forms must be submitted to the Departmental Examination Officer before Week 4.

2. EXAMINATION & CGPA STANDARDS:
- Minimum class attendance required to sit for semester examinations: 75%.
- Grading System: A (70-100%, 5.0 pts), B (60-69%, 4.0 pts), C (50-59%, 3.0 pts), D (45-49%, 2.0 pts), E (40-44%, 1.0 pt), F (0-39%, 0.0 pts).
- Academic Probation: A student whose Cumulative Grade Point Average (CGPA) falls below 1.50 at the end of any academic session shall be placed on PROBATION for one session.
- Withdrawal: A student whose CGPA remains below 1.00 at the end of probation session shall be advised to withdraw from the University.

3. EXAMINATION MALPRACTICE REGULATIONS:
- Carrying unauthorized materials (microchips, smartphones, smartwatches) into examination halls results in EXPULSION from Ahmadu Bello University.
- Impersonation or copying attracts immediate expulsion and notification to security authorities.`,
    summary: 'Official Ahmadu Bello University Academic Handbook covering credit loads (15-24), 75% exam attendance rules, CGPA probation threshold (1.50), withdrawal threshold (<1.00), and strict expulsion rules for exam malpractice.',
    keyTerms: ['student handbook', 'regulations', 'cgpa', 'probation', 'withdrawal', 'credit load', 'exam rules', 'expulsion', 'attendance'],
    source: 'ABU Senate Registry & Division of Student Affairs',
    publishedAt: '2024-09-01T08:00:00.000Z',
    lastVerifiedAt: '2026-01-10T09:00:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Verified',
    version: 'v2.1',
    fileSize: '4.2 MB',
    uploadedAt: '2024-09-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-002',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'ABU Senate Academic Calendar & Deadlines (2024/2025 Archive)',
    category: 'Academic Calendar',
    fileType: 'PDF',
    content: `AHMADU BELLO UNIVERSITY, ZARIA - SENATE APPROVED ACADEMIC CALENDAR (2024/2025 ARCHIVE)

FIRST SEMESTER:
- Monday 14th October 2024: Portal opens for online course registration for all returning and fresh students.
- Friday 1st November 2024: Registration deadline for First Semester. Late registration closes at midnight.
- Monday 4th November 2024: Lectures commence across all faculties (Main Campus & Kongo Campus).
- Tuesday 19th November 2024: 72nd Matriculation Ceremony for Freshmen at the Assembly Hall.
- Monday 10th February 2025 - Saturday 1st March 2025: First Semester Examinations.

SECOND SEMESTER:
- Monday 17th March 2025: Second Semester Lectures commence.
- Monday 16th June 2025 - Saturday 5th July 2025: Second Semester Examinations.
- Monday 1st July 2025: Commencement of SIWES Industrial Attachment for eligible 300L/400L students.
Note: Verify the latest current-session Senate calendar update from the Registrar.`,
    summary: 'Archived 2024/2025 academic session calendar. Marked Outdated until the current academic session calendar is imported by university administration.',
    keyTerms: ['academic calendar', 'registration deadline', 'matriculation', 'examinations', 'siwes', 'recess', 'semesters', 'dates'],
    source: 'ABU Senate Secretariat',
    publishedAt: '2024-10-01T09:00:00.000Z',
    lastVerifiedAt: '2025-07-05T11:00:00.000Z',
    academicSession: '2024/2025',
    reviewStatus: 'Outdated',
    version: 'v1.0',
    fileSize: '1.8 MB',
    uploadedAt: '2024-10-01T09:00:00.000Z',
    updatedAt: '2025-07-05T11:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-003',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'Faculty of Engineering & Computing Building Directory & Course Outlines',
    category: 'Faculties',
    fileType: 'DOCX',
    content: `AHMADU BELLO UNIVERSITY - FACULTY OF ENGINEERING & COMPUTING DIRECTORY

1. LOCATION & BUILDINGS:
- The Faculty of Engineering is located on the Main Campus, Samaru, opposite Kashim Ibrahim Library and south of the Senate Building.
- Key Complexes: Phase 1 Engineering Block, Phase 2 Computer Engineering & Automation Centre, Mechanical Engineering Workshops, Water Resources Building.

2. DEPARTMENTS:
- Department of Computer Engineering
- Department of Electrical & Electronics Engineering
- Department of Mechanical Engineering
- Department of Water Resources & Environmental Engineering
- Department of Civil Engineering

3. FEATURED COMPUTER ENGINEERING / SCIENCE COURSES:
- COSC 101: Introduction to Computer Systems & Algorithmic Problem Solving (3 Credits)
- COSC 201: Data Structures and Algorithms in C++/Python (3 Credits)
- EEEG 301: Microprocessor Architecture and Assembly Language Programming (3 Credits)
- COSC 305: Database Systems Design & SQL (3 Credits)
- COSC 401: Software Engineering & Artificial Intelligence Applications (4 Credits)`,
    summary: 'Directory of the Faculty of Engineering located on Main Campus opposite Kashim Ibrahim Library. Lists key departments, building locations, and core computer/engineering course codes (COSC 101, COSC 201, EEEG 301, COSC 401).',
    keyTerms: ['faculty of engineering', 'computer engineering', 'electrical engineering', 'mechanical engineering', 'courses', 'building location', 'cosc 101', 'samaru'],
    source: 'Deanery, Faculty of Engineering ABU Zaria',
    publishedAt: '2024-08-20T14:00:00.000Z',
    lastVerifiedAt: '2026-01-12T10:00:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Verified',
    version: 'v1.4',
    fileSize: '2.5 MB',
    uploadedAt: '2024-08-20T14:00:00.000Z',
    updatedAt: '2026-01-12T10:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-004',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'BSc Computer Science Curriculum, Departmental Guide & SIWES Regulations',
    category: 'Courses',
    fileType: 'PDF',
    content: `DEPARTMENT OF COMPUTER SCIENCE - FACULTY OF PHYSICAL SCIENCES, ABU ZARIA

1. PROGRAMME OVERVIEW:
The Department of Computer Science offers a 4-Year B.Sc Degree in Computer Science designed to equip students with core software engineering, artificial intelligence, cybersecurity, and system architecture skills.

2. HOW TO APPLY & UNDERTAKE SIWES (Students Industrial Work Experience Scheme):
- Target Level: 300 Level Students (SIWES 300). Duration: 6 Months (July - December).
- Step 1: Request an official ITF Placement Request Letter from the Departmental SIWES Coordinator at room 204, Computer Science Department.
- Step 2: Submit the letter to your target host organization (e.g. NITDA, Galaxy Backbone, Banks, Tech Hubs).
- Step 3: Once accepted, return the signed Acceptance Slip to the ABU SIWES Central Unit near Senate Building.
- Step 4: Fill the ITF Logbook weekly. Supervisors will conduct unannounced physical/virtual visits.`,
    summary: 'Complete guide for BSc Computer Science at ABU Zaria. Contains full step-by-step SIWES application process for 300L students (ITF letters, host organization acceptance, logbooks).',
    keyTerms: ['computer science', 'siwes', 'itf', 'industrial training', 'application process', 'department', 'courses', 'logbook'],
    source: 'Department of Computer Science, ABU Zaria',
    publishedAt: '2024-08-15T10:00:00.000Z',
    lastVerifiedAt: '2026-01-12T10:00:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Verified',
    version: 'v1.3',
    fileSize: '3.1 MB',
    uploadedAt: '2024-08-15T10:00:00.000Z',
    updatedAt: '2026-01-12T10:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-005',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'ABU Main Campus Map, Senate Building & ICT Centre Navigational Guide',
    category: 'Campus Maps',
    fileType: 'TEXT',
    content: `AHMADU BELLO UNIVERSITY SAMARU MAIN CAMPUS MAP & LANDMARK GUIDE

1. SENATE BUILDING (CENTRAL ADMINISTRATION):
- Location: Central administrative rotunda of Samaru Main Campus, directly facing the Main Gate avenue.
- Services: Vice-Chancellor's Office, Registrar's Office, Bursary & School Fees Verification, Admissions & Records Office, Transcripts Desk.

2. ICT CENTRE & CBT COMPLEX (IYA ABUBAKAR COMPUTER CENTRE):
- Location: Adjacent to the Faculty of Physical Sciences, behind Kashim Ibrahim Library (KIL).
- Facilities: 1000+ seat CBT e-Testing Centre, University Fiber-Optic Network Operations Centre (NOC), Student Portal Helpdesk.

3. KASHIM IBRAHIM LIBRARY (KIL):
- Main University Library located at the central quadrangle. Extended study hours during examination periods.
- Offers digital e-Library access, thesis repository, and quiet study carrels.`,
    summary: 'Geographical landmark guide for ABU Samaru Main Campus. Senate Building handles VC/Registrar/Transcripts, ICT Centre handles e-Exams/Portal, Kashim Ibrahim Library (KIL) provides central study access.',
    keyTerms: ['senate building', 'ict centre', 'kashim ibrahim library', 'kil', 'cbt centre', 'main campus', 'map', 'landmarks', 'location'],
    source: 'ABU Directorate of Physical Planning & Municipal Services',
    publishedAt: '2024-07-10T11:00:00.000Z',
    lastVerifiedAt: '2026-01-10T12:00:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Verified',
    version: 'v2.0',
    fileSize: '5.6 MB',
    uploadedAt: '2024-07-10T11:00:00.000Z',
    updatedAt: '2026-01-10T12:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-006',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'ABU Hostel Allocations, Facilities & Residential Code of Conduct',
    category: 'Hostel Information',
    fileType: 'PDF',
    content: `DIVISION OF STUDENT AFFAIRS - RESIDENTIAL HOSTEL CODE & REGULATIONS

1. HOSTEL DIRECTORY:
- Female Halls: Amina Hall, Suleiman Hall (updated female undergraduate residence), Isa Kaita Hall.
- Male Halls: Danfodio Hall, Alexander Hall.
- Postgraduate Residence: Ribadu Hall.

2. CODE OF CONDUCT & RULES:
- Allocation: Hostel spaces are strictly non-transferable. Selling or buying hostel bedspaces results in immediate expulsion from the hostel and disciplinary action.
- Quiet Hours: Strictly enforced from 10:00 PM to 6:00 AM daily.
- Electrical Appliances: Use of unauthorized heavy electrical cookers and hotplates in rooms is strictly prohibited due to fire safety regulations.
- Sanitation: Weekly hostel environment inspection is conducted every Saturday morning by the Hall Wardens.`,
    summary: 'Updated residence policy for ABU Halls (Suleiman Hall as Female Hostel, Amina Hall, Danfodio Hall, Alexander Hall, Ribadu Hall). Prohibits selling bedspaces, enforces quiet hours (10 PM - 6 AM), and bans hazardous hotplates.',
    keyTerms: ['hostel regulations', 'suleiman hall', 'amina hall', 'danfodio hall', 'ribadu hall', 'bedspace', 'quiet hours', 'sanitation', 'accommodation'],
    source: 'ABU Student Affairs Division - Hostel Management',
    publishedAt: '2025-02-01T13:00:00.000Z',
    lastVerifiedAt: '2026-01-15T09:30:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Verified',
    version: 'v2.2',
    fileSize: '2.1 MB',
    uploadedAt: '2025-02-01T13:00:00.000Z',
    updatedAt: '2026-01-15T09:30:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  },
  {
    id: 'abu-doc-007',
    universityId: ABU_UNIVERSITY_ID,
    institution: 'Ahmadu Bello University, Zaria',
    title: 'ABU Campus Emergency Contact Guidance & Medical Centre Services',
    category: 'Emergency Contacts',
    fileType: 'CSV',
    content: `AHMADU BELLO UNIVERSITY EMERGENCY SERVICES & CAMPUS HELP UNITS
Note: Verify active local extension numbers at the Samaru Security Post or Student Affairs Desk.

Service Unit | Location | Operating Hours
ABU Security Task Force | Main Security Post, Samaru | 24 Hours / 7 Days
University Health Services (Sick Bay) | Samaru Main Campus near Hostel Corridor | 24 Hours / Emergency Ambulance
Fire & Rescue Services | Works & Maintenance Depot | 24 Hours Emergency Response
Student Affairs Helpline | Senate Building Annex | 8:00 AM - 4:00 PM (Mon-Fri)
ICT Portal Support Desk | Iya Abubakar Computer Centre | 8:00 AM - 6:00 PM (Mon-Sat)
Counseling & Therapy Centre | Division of Student Affairs | 9:00 AM - 5:00 PM (Mon-Fri)`,
    summary: 'Campus emergency response units and operating hours for ABU Security, Sick Bay Medical Centre, Fire & Rescue, ICT Helpdesk, and Student Counseling.',
    keyTerms: ['emergency contacts', 'security', 'sick bay', 'medical centre', 'fire service', 'ict support', 'helpdesk'],
    source: 'ABU Security & Health Services Directorate',
    publishedAt: '2024-08-01T08:00:00.000Z',
    lastVerifiedAt: '2025-11-01T14:00:00.000Z',
    academicSession: '2025/2026',
    reviewStatus: 'Needs Review',
    version: 'v1.2',
    fileSize: '450 KB',
    uploadedAt: '2024-08-01T08:00:00.000Z',
    updatedAt: '2025-11-01T14:00:00.000Z',
    indexingStatus: 'Indexed',
    isPreset: true
  }
];
