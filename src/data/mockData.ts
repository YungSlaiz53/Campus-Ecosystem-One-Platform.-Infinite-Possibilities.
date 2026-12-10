import {
  UserProfile,
  RewardPerk,
  LectureNote,
  ComplaintTicket,
  Building,
  CVData,
  CareerRecommendation,
  University,
  Announcement,
  CampusEvent,
  MarketplaceListing
} from '../types';
import { ABU_UNIVERSITY_ID } from './abuKnowledgeData';

export const DEFAULT_UNIVERSITIES: University[] = [
  {
    id: ABU_UNIVERSITY_ID,
    name: 'Ahmadu Bello University, Zaria',
    abbreviation: 'ABU',
    emailDomain: 'abu.edu.ng',
    country: 'Nigeria',
    region: 'Kaduna State',
    city: 'Zaria',
    address: 'Samaru Main Campus, Zaria, Kaduna State, Nigeria',
    timezone: 'Africa/Lagos',
    currency: 'NGN',
    website: 'https://abu.edu.ng',
    contactEmail: 'registrar@abu.edu.ng',
    contactPhone: 'Campus Registry Desk',
    faculties: [
      'Physical Sciences',
      'Engineering',
      'Life Sciences',
      'Medicine & Health Sciences',
      'Law',
      'Administration',
      'Arts',
      'Environmental Design',
      'Social Sciences'
    ],
    departments: [
      'Computer Science',
      'Computer Engineering',
      'Electrical Engineering',
      'Mechanical Engineering',
      'Civil Engineering',
      'Mathematics',
      'Law',
      'Accounting',
      'Medicine'
    ],
    courses: ['COSC 101', 'COSC 201', 'COSC 305', 'COSC 401', 'EEEG 301', 'GENS 101'],
    announcementSources: ['ABU Senate Registry', 'Division of Student Affairs', 'Iya Abubakar ICT Centre'],
    academicCalendarSummary: 'Two-semester modular academic year with 300L/400L SIWES industrial training window.',
    mapConfig: {
      centerLat: 11.1512,
      centerLng: 7.6489,
      defaultZoom: 16,
      campusBoundsLabel: 'Samaru Main Campus & Kongo Campus, Zaria'
    },
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

export const INITIAL_USER: UserProfile = {
  id: 'std-preview',
  universityId: ABU_UNIVERSITY_ID,
  name: 'Guest Student',
  studentId: 'GUEST-000',
  regNumber: 'GUEST-000',
  role: 'student',
  faculty: 'Physical Sciences',
  department: 'Computer Science',
  major: 'Computer Science',
  year: 'Year 1 (Freshman)',
  avatar: '',
  points: 0,
  streakDays: 0,
  experience: 0,
  level: 1,
  quizzesCompleted: 0,
  quizAccuracy: 0,
  totalUploads: 0,
  complaintsFiled: 0,
  careerDocsGenerated: 0,
  navigatorSearches: 0,
  cgpaSessions: 0,
  cgpa: 0.0,
  targetCgpa: 0.0,
  completedCredits: 0,
  remainingCredits: 120,
  unlockedBadges: [],
  rank: 'Beginner',
  createdAt: '2026-01-15T08:00:00.000Z',
  lastLogin: '2026-01-15T08:00:00.000Z',
  status: 'active',
  notifications: [],
  privacySettings: {
    externalAiConsent: false,
    allowLocationRequests: true,
    locationPrecision: 'approximate',
    showEmailPublicly: false,
    showAcademicProgressPublicly: false
  },
  notificationPrefs: {
    friendRequests: true,
    locationSharing: true,
    announcements: true,
    events: true,
    helpDesk: true,
    academicReminders: true
  }
};

export const REWARD_PERKS: RewardPerk[] = [
  {
    id: 'r1',
    title: 'Library Silent Study Pod Pass',
    description: 'Priority reservation for quiet individual study pods at the main university library.',
    pointsCost: 350,
    category: 'library',
    icon: 'BookOpen',
    code: 'LIB-POD-8832'
  },
  {
    id: 'r2',
    title: 'Campus Pulse Priority Ticket Credit',
    description: 'Submit an infrastructure or facility ticket on Campus Pulse (100 PTS per ticket).',
    pointsCost: 100,
    category: 'printing',
    icon: 'Printer',
    code: 'PULSE-TKT-100'
  },
  {
    id: 'r3',
    title: '100 Campus Printing Credits',
    description: 'Academic document printing credits redeemable at participating campus labs.',
    pointsCost: 200,
    category: 'printing',
    icon: 'Printer',
    code: 'PRNT-CRED-5541'
  },
  {
    id: 'r4',
    title: 'Sports Complex Locker Pass',
    description: '1-month reserved locker pass at the university sports pavilion.',
    pointsCost: 600,
    category: 'recreation',
    icon: 'Dumbbell',
    code: 'GYM-LCK-9901'
  }
];

export const INITIAL_NOTES: LectureNote[] = [
  {
    id: 'note-1',
    universityId: ABU_UNIVERSITY_ID,
    title: 'CS301: Distributed Systems & Consensus Algorithms',
    subject: 'Computer Science',
    uploadedAt: '2026-01-20',
    fileSize: '1.4 MB',
    difficulty: 'Hard',
    content: `Distributed systems rely on consensus protocols like Raft and Paxos to ensure consistency across independent nodes. Raft simplifies consensus by breaking it down into Leader Election, Log Replication, and Safety. A leader is elected via randomized heartbeat timeouts. If a node loses heartbeats from the current leader, it becomes a candidate and requests votes from peers.

Log compaction via snapshotting prevents infinite log growth. Byzantine Fault Tolerance (BFT) addresses malicious or arbitrary node failures, requiring at least 3f + 1 total nodes to tolerate f faulty nodes. Network partitioning triggers split-brain scenarios if quorum size (n/2 + 1) is not strictly enforced.`,
    summary: 'Comprehensive guide to distributed consensus algorithms, Raft leader election, Paxos consistency, and Byzantine Fault Tolerance (BFT) bounds.',
    keyConcepts: [
      'Raft Consensus Protocol',
      'Leader Election & Heartbeats',
      'Log Replication & Snapshotting',
      'Byzantine Fault Tolerance (3f + 1)',
      'Quorum Enforcement'
    ],
    flashcards: [
      {
        id: 'fc-1',
        front: 'What quorum size does Raft require to elect a leader safely?',
        back: 'A strict majority quorum of n/2 + 1 nodes in the cluster.'
      },
      {
        id: 'fc-2',
        front: 'Minimum nodes needed for Byzantine Fault Tolerance with f faulty nodes?',
        back: '3f + 1 total nodes.'
      },
      {
        id: 'fc-3',
        front: 'How does Raft prevent unbounded log growth?',
        back: 'Snapshotting and log compaction.'
      }
    ],
    quizzes: [
      {
        id: 'quiz-101',
        noteId: 'note-1',
        universityId: ABU_UNIVERSITY_ID,
        title: 'Distributed Systems & Raft Consensus Quiz',
        subject: 'Computer Science',
        pointsValue: 200,
        difficulty: 'Hard',
        createdAt: '2026-01-20',
        questions: [
          {
            id: 'q1',
            question: 'In Raft consensus, how does a candidate node become a Leader?',
            options: [
              'By winning a vote from the majority quorum (n/2 + 1)',
              'By having the largest database capacity',
              'By pinging the server 100 times per second',
              'By manual administrator assignment'
            ],
            correctAnswerIndex: 0,
            explanation: 'Raft requires receiving votes from a strict majority quorum of cluster nodes to guarantee safety.'
          },
          {
            id: 'q2',
            question: 'How many total nodes are required in a Byzantine Fault Tolerant system to tolerate f faulty nodes?',
            options: ['2f + 1 nodes', '3f + 1 nodes', 'f + 2 nodes', '4f nodes'],
            correctAnswerIndex: 1,
            explanation: 'BFT systems require at least 3f + 1 nodes to withstand f malicious or failing nodes.'
          },
          {
            id: 'q3',
            question: 'What mechanism in Raft prevents node log files from growing indefinitely?',
            options: [
              'Manual log deletion',
              'Snapshotting & Log Compaction',
              'Rebooting cluster nodes daily',
              'Ignoring duplicate logs'
            ],
            correctAnswerIndex: 1,
            explanation: 'Snapshotting writes the current state to disk and discards older log entries.'
          }
        ]
      }
    ]
  },
  {
    id: 'note-2',
    universityId: ABU_UNIVERSITY_ID,
    title: 'EE210: Digital Signal Processing & FFT',
    subject: 'Engineering',
    uploadedAt: '2026-01-18',
    fileSize: '2.1 MB',
    difficulty: 'Medium',
    content: `The Discrete Fourier Transform (DFT) converts time-domain signals into frequency-domain spectrums with O(N^2) complexity. The Fast Fourier Transform (FFT), pioneered by Cooley and Tukey, reduces this complexity to O(N log N) using a divide-and-conquer butterfly structure.

Nyquist-Shannon Sampling Theorem dictates that to reconstruct a bandlimited signal without aliasing, the sampling frequency must exceed twice the maximum frequency component (Fs > 2 * Fmax). Low-pass anti-aliasing filters are placed prior to ADC sampling to attenuate high-frequency noise.`,
    summary: 'Mathematical overview of DFT vs FFT algorithms, Cooley-Tukey butterfly operations, and Nyquist-Shannon sampling limits.',
    keyConcepts: [
      'Discrete Fourier Transform (DFT)',
      'Cooley-Tukey FFT O(N log N)',
      'Nyquist-Shannon Sampling Theorem',
      'Aliasing & Anti-aliasing Filters',
      'Time to Frequency Domain Conversion'
    ],
    flashcards: [
      {
        id: 'fc-4',
        front: 'What is the asymptotic time complexity of FFT compared to DFT?',
        back: 'FFT runs in O(N log N) compared to O(N^2) for naive DFT.'
      },
      {
        id: 'fc-5',
        front: 'State the Nyquist-Shannon sampling inequality.',
        back: 'Fs > 2 * Fmax (sampling frequency must exceed twice the maximum signal frequency).'
      }
    ],
    quizzes: [
      {
        id: 'quiz-102',
        noteId: 'note-2',
        universityId: ABU_UNIVERSITY_ID,
        title: 'Digital Signal Processing & Sampling Quiz',
        subject: 'Engineering',
        pointsValue: 100,
        difficulty: 'Medium',
        createdAt: '2026-01-18',
        questions: [
          {
            id: 'q1',
            question: 'What is the computational complexity of the Fast Fourier Transform (FFT)?',
            options: ['O(N^2)', 'O(N log N)', 'O(N^3)', 'O(1)'],
            correctAnswerIndex: 1,
            explanation: 'FFT reduces the DFT matrix calculation from O(N^2) to O(N log N).'
          },
          {
            id: 'q2',
            question: 'If a signal contains maximum frequency Fmax = 12 kHz, what is the minimum Nyquist sampling rate?',
            options: ['12 kHz', '24 kHz', '48 kHz', '6 kHz'],
            correctAnswerIndex: 1,
            explanation: 'Nyquist frequency requirement is Fs > 2 * Fmax = 24 kHz.'
          }
        ]
      }
    ]
  }
];

export const INITIAL_COMPLAINTS: ComplaintTicket[] = [
  {
    id: 'TKT-8021',
    universityId: ABU_UNIVERSITY_ID,
    title: 'Main Water Pipe Leak in Hostel Block B Restroom',
    description: 'High pressure leak under 2nd floor sink causing standing water near electrical sockets.',
    category: 'Facilities',
    urgency: 'High',
    location: 'Hostel Block B, Floor 2, East Restroom',
    reportedBy: 'Pilot Campus Report',
    reportedAt: '2026-01-23 09:15',
    status: 'Technician Dispatched',
    aiSuggestedDepartment: 'Estates & Plumbing Maintenance',
    aiEstimatedTurnaround: '2 hours',
    aiActionPlan: '1. Isolate floor riser valve.\n2. Replace damaged PVC joint sealant.\n3. Inspect nearby conduit.',
    adminNotes: 'Maintenance team dispatched for isolation valve check.',
    upvotes: 18,
    hasUpvoted: false,
    isDemoSeed: true
  },
  {
    id: 'TKT-8012',
    universityId: ABU_UNIVERSITY_ID,
    title: 'Wi-Fi Access Point Dropping Connections in Library Study Hall',
    description: 'Access point disconnects students intermittently during peak study hours.',
    category: 'IT & Tech',
    urgency: 'Medium',
    location: 'Kashim Ibrahim Library, 3rd Floor Quiet Zone',
    reportedBy: 'Pilot Campus Report',
    reportedAt: '2026-01-21 11:00',
    status: 'Resolved',
    aiSuggestedDepartment: 'Network Infrastructure Team',
    aiEstimatedTurnaround: '12 hours',
    aiActionPlan: 'Rebalance 5GHz channels and verify controller uptime.',
    adminNotes: 'Firmware updated and band steering enabled.',
    upvotes: 24,
    hasUpvoted: false,
    isDemoSeed: true
  }
];

export const CAMPUS_BUILDINGS: Building[] = [
  {
    id: 'bld-kil',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Kashim Ibrahim Library (KIL)',
    code: 'KIL',
    category: 'Library',
    coordinates: [11.1512, 7.6489],
    latitude: 11.1512,
    longitude: 7.6489,
    address: 'Central Quadrangle, ABU Samaru Main Campus, Zaria',
    building: 'Kashim Ibrahim Library Complex',
    floorOrRoom: 'Ground - 3rd Floor Reading Halls',
    accessibility: 'Ramp entrance at main rotunda, ground floor accessible reading desks',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: "ABU Zaria's main central academic library holding print & digital research archives and quiet study halls.",
    openingHours: '08:00 - 22:00 (Mon-Sat)',
    departments: ['University Library Services', 'E-Learning Center', 'Research Archives'],
    facilities: ['Digital Research Lab', 'Bound Periodicals Wing', 'Silent Study Pods', 'Photocopy Hub'],
    occupancyStatus: 'Busy'
  },
  {
    id: 'bld-cs',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Department of Computer Science',
    code: 'DCS',
    category: 'Department',
    coordinates: [11.1520, 7.6475],
    latitude: 11.1520,
    longitude: 7.6475,
    address: 'Faculty of Physical Sciences, ABU Samaru Main Campus, Zaria',
    building: 'Computer Science Complex',
    floorOrRoom: 'Rooms 101 - 210',
    accessibility: 'Step-free ground floor labs and lecture rooms',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Faculty of Physical Sciences, ABU Samaru main campus. Houses software studios and computing laboratories.',
    openingHours: '07:30 - 20:00 (Mon-Fri)',
    departments: ['Computer Science', 'Cybersecurity', 'Data Science'],
    facilities: ['Software Engineering Studio', 'Computing Lab', 'Hardware Systems Workshop'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-eng',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Faculty of Engineering Complex',
    code: 'ENG',
    category: 'Lecture',
    coordinates: [11.1535, 7.6460],
    latitude: 11.1535,
    longitude: 7.6460,
    address: 'Opposite Kashim Ibrahim Library, ABU Samaru Main Campus',
    building: 'Engineering Phase 1 & 2',
    accessibility: 'Ground-level workshop access ramps',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Engineering faculty housing Electrical, Mechanical, Chemical, Civil, Computer, and Water Resources Engineering.',
    openingHours: '08:00 - 19:00 (Mon-Fri)',
    departments: ['Electrical Eng', 'Mechanical Eng', 'Chemical Eng', 'Civil Eng', 'Computer Eng'],
    facilities: ['CAD/CAM Computer Lab', 'Thermodynamics Workshop', 'High Voltage Testing Hall'],
    occupancyStatus: 'Busy'
  },
  {
    id: 'bld-ict',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Iya Abubakar Institute of ICT (CBT Centre)',
    code: 'ICT',
    category: 'Laboratory',
    coordinates: [11.1518, 7.6481],
    latitude: 11.1518,
    longitude: 7.6481,
    address: 'Behind Kashim Ibrahim Library, ABU Samaru Main Campus',
    building: 'ICICT Complex',
    accessibility: 'Ramp entrance to main CBT e-examination hall',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Central campus ICT hub, CBT testing centre, and student portal support desk.',
    openingHours: '08:00 - 18:00 (Mon-Sat)',
    departments: ['ICICT Helpdesk', 'CBT Examinations Unit', 'Network Operations'],
    facilities: ['1000+ Seat CBT Hall', 'Student Portal Desk', 'Server Room'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-mph',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Multipurpose Hall (MPH) & Assembly Hall',
    code: 'MPH',
    category: 'Lecture',
    coordinates: [11.1505, 7.6500],
    latitude: 11.1505,
    longitude: 7.6500,
    address: 'Samaru Main Campus Auditorium Precinct',
    building: 'Assembly Hall',
    accessibility: 'Wide ground entrance doors',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Major academic lecture and event hall venue for university matriculation, exams, and townhalls.',
    openingHours: '07:00 - 21:00 (Daily)',
    departments: ['University Examinations Board', 'Student Affairs'],
    facilities: ['1500-Seat Auditorium', 'PA Audio System', 'Exhibition Foyer'],
    occupancyStatus: 'Full'
  },
  {
    id: 'bld-etf',
    universityId: ABU_UNIVERSITY_ID,
    name: 'ETF & Twin Lecture Theaters (TLT)',
    code: 'TLT',
    category: 'Lecture',
    coordinates: [11.1525, 7.6490],
    latitude: 11.1525,
    longitude: 7.6490,
    address: 'Science Precinct, ABU Samaru Main Campus',
    building: 'Twin Lecture Theater Complex',
    accessibility: 'Ground-level lower rows accessible',
    isLandmark: false,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Lecture theater complex for large faculty undergraduate lectures, general studies, and seminars.',
    openingHours: '07:30 - 20:00 (Mon-Sat)',
    departments: ['General Studies (GENS)', 'Faculty of Physical Sciences'],
    facilities: ['Projector Screens', 'Tiered Seating', 'Public Address System'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-suleiman',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Suleiman Hall (Female Hostel)',
    code: 'SLM',
    category: 'Hostel',
    coordinates: [11.1485, 7.6450],
    latitude: 11.1485,
    longitude: 7.6450,
    address: 'Near Samaru Main Gate Corridor, ABU Zaria',
    building: 'Suleiman Hall Blocks',
    accessibility: 'Ground floor residential rooms & paved courtyard walkways',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Female undergraduate residence hall near Samaru Main Gate with student quadrangle and dining stalls.',
    openingHours: '24/7 Student Resident Access',
    departments: ['Female Hostel Affairs Management'],
    facilities: ['Common Room', 'Snack Kiosks', 'Laundry Area', 'Security Checkpoint'],
    occupancyStatus: 'Busy'
  },
  {
    id: 'bld-amina',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Amina Hall (Female Hostel)',
    code: 'AMN',
    category: 'Hostel',
    coordinates: [11.1490, 7.6465],
    latitude: 11.1490,
    longitude: 7.6465,
    address: 'Near Faculty of Science, ABU Samaru Main Campus',
    building: 'Amina Hall Complex',
    accessibility: 'Paved courtyard access',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Major female undergraduate residence hall featuring inner courtyard gardens and reading lounge.',
    openingHours: '24/7 Student Resident Access',
    departments: ['Female Hostel Welfare Office'],
    facilities: ['Security Post', 'Convenience Shop', 'Reading Room'],
    occupancyStatus: 'Full'
  },
  {
    id: 'bld-alexander',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Alexander Hall (Student Hostel)',
    code: 'ALX',
    category: 'Hostel',
    coordinates: [11.1470, 7.6440],
    latitude: 11.1470,
    longitude: 7.6440,
    address: 'Hostel Quadrangle, ABU Samaru Main Campus',
    building: 'Alexander Hall',
    accessibility: 'Ground-level courtyard rooms',
    isLandmark: false,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Historic student residence block with spacious quadrangle, sports courts, and study lounges.',
    openingHours: '24/7 Resident Access',
    departments: ['Student Housing'],
    facilities: ['Basketball Ring', 'Common Lounge', 'Study Hall'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-ribadu',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Ribadu Hall (Postgraduate Hostel)',
    code: 'RBD',
    category: 'Hostel',
    coordinates: [11.1460, 7.6430],
    latitude: 11.1460,
    longitude: 7.6430,
    address: 'Postgraduate Quarters, ABU Samaru Main Campus',
    building: 'Ribadu Hall',
    accessibility: 'Ground floor suites available',
    isLandmark: false,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Residential quarters for ABU master and doctoral postgraduate research students.',
    openingHours: '24/7 Resident Access',
    departments: ['School of Postgraduate Studies'],
    facilities: ['Silent Study Lounges', 'Wi-Fi Access', 'Laundry Area'],
    occupancyStatus: 'Low'
  },
  {
    id: 'bld-danfodio',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Danfodio Hall (Male Hostel)',
    code: 'DFD',
    category: 'Hostel',
    coordinates: [11.1480, 7.6420],
    latitude: 11.1480,
    longitude: 7.6420,
    address: 'Near Sports Complex, ABU Samaru Main Campus',
    building: 'Danfodio Hall',
    accessibility: 'Ground floor quadrangle walkways',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Undergraduate male student residence blocks near the sports complex.',
    openingHours: '24/7 Resident Access',
    departments: ['Hostel Affairs'],
    facilities: ['Outdoor Courtyard', 'Common Room', 'Snack Mart'],
    occupancyStatus: 'Busy'
  },
  {
    id: 'bld-senate',
    universityId: ABU_UNIVERSITY_ID,
    name: 'ABU Senate Building & Administration',
    code: 'SEN',
    category: 'Admin',
    coordinates: [11.1540, 7.6510],
    latitude: 11.1540,
    longitude: 7.6510,
    address: 'Main Gate Rotunda, ABU Samaru Main Campus, Zaria',
    building: 'Senate Building Tower',
    accessibility: 'Elevator & ground ramp access to help desks',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: "Central administration tower housing Vice Chancellor's Office, Academic Registrar, Bursary, and Admissions.",
    openingHours: '08:00 - 16:00 (Mon-Fri)',
    departments: ['Vice Chancellor Office', 'Academic Office', 'Bursary', 'Student Affairs Division'],
    facilities: ['Senate Chamber', 'Help Desk', 'Transcript Office', 'Bursary Cash Office'],
    occupancyStatus: 'Low'
  },
  {
    id: 'bld-sickbay',
    universityId: ABU_UNIVERSITY_ID,
    name: 'ABU University Health Services (Sick Bay)',
    code: 'SBAY',
    category: 'Clinic',
    coordinates: [11.1500, 7.6440],
    latitude: 11.1500,
    longitude: 7.6440,
    address: 'Samaru Main Campus Medical Precinct, Zaria',
    building: 'University Health Services Clinic',
    accessibility: 'Wheelchair-accessible ambulance bay & clinic entrance',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Campus medical clinic providing 24/7 emergency consultation, pharmacy, and diagnostic lab.',
    openingHours: '24/7 Emergency Medical Care',
    departments: ['University Health Services', 'Pharmacy', 'Laboratory Services'],
    facilities: ['Ambulance Service', 'Pharmacy Bay', 'Observation Wards', 'In-patient Clinic'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-social-centre',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Student Social Centre & Cafeteria Court',
    code: 'SCNT',
    category: 'Food',
    coordinates: [11.1495, 7.6472],
    latitude: 11.1495,
    longitude: 7.6472,
    address: 'Central Student Precinct, ABU Samaru Main Campus',
    building: 'Student Social Centre',
    accessibility: 'Ground-level dining courtyard',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Student dining pavilion, cafes, stationery shops, and student union meeting hub.',
    openingHours: '07:00 - 22:00 (Daily)',
    departments: ['Student Union', 'Catering Vendors'],
    facilities: ['Cafeterias', 'Bookshop', 'Printing Kiosks', 'Student Lounge'],
    occupancyStatus: 'Busy'
  },
  {
    id: 'bld-main-gate',
    universityId: ABU_UNIVERSITY_ID,
    name: 'ABU Samaru Main Gate',
    code: 'GATE',
    category: 'Gate',
    coordinates: [11.1558, 7.6524],
    latitude: 11.1558,
    longitude: 7.6524,
    address: 'Sokoto Road Entrance, Samaru, Zaria',
    building: 'Main Campus Security Gate',
    accessibility: 'Paved pedestrian & vehicle lanes',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Primary entrance to Ahmadu Bello University Samaru Campus with security checkpoint and campus shuttle stand.',
    openingHours: '24/7 Security Controlled Access',
    departments: ['ABU Security Task Force'],
    facilities: ['Shuttle Pick-up Bay', 'Visitor Desk', 'Security Post'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-sports',
    universityId: ABU_UNIVERSITY_ID,
    name: 'ABU Sports Complex & Gymnasium',
    code: 'SPRT',
    category: 'Recreation',
    coordinates: [11.1450, 7.6480],
    latitude: 11.1450,
    longitude: 7.6480,
    address: 'Sports Pavilion Road, ABU Samaru Main Campus',
    building: 'Sports Complex',
    accessibility: 'Ground-level track & pavilion access',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'Football pitch, athletics track, indoor gymnasium, basketball, and tennis courts.',
    openingHours: '06:30 - 21:00 (Daily)',
    departments: ['ABU Sports Council'],
    facilities: ['Fitness Gym', 'Tennis Courts', 'Basketball Pavilion', 'Athletics Track'],
    occupancyStatus: 'Moderate'
  },
  {
    id: 'bld-kongo',
    universityId: ABU_UNIVERSITY_ID,
    name: 'Kongo Campus (Faculty of Law & Administration)',
    code: 'KNG',
    category: 'Lecture',
    coordinates: [11.1120, 7.7200],
    latitude: 11.1120,
    longitude: 7.7200,
    address: 'Kongo Campus, Zaria City, Kaduna State',
    building: 'Kongo Academic Precinct',
    accessibility: 'Accessible ground-level moot court and library access',
    isLandmark: true,
    coordinateAccuracy: 'campus-centroid',
    verifiedAt: '2026-01-15T00:00:00.000Z',
    description: 'ABU Kongo Campus in Zaria city housing Faculty of Law, Faculty of Administration, and Law Library.',
    openingHours: '08:00 - 20:00 (Mon-Sat)',
    departments: ['Law', 'Public Administration', 'Accounting', 'Business Administration'],
    facilities: ['Law Library', 'Moot Court', 'Administration Lecture Halls', 'Hostel Blocks'],
    occupancyStatus: 'Busy'
  }
];

export const INITIAL_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-pilot-1',
    universityId: ABU_UNIVERSITY_ID,
    title: 'Welcome to Universal Campus Ecosystem (ABU Pilot)',
    content: 'Offline knowledge search, Google Maps directions, and consent-based two-way friend locator are active. Enable local AI (Ollama/Gemma 4) or review privacy preferences in your profile settings.',
    type: 'info',
    category: 'Official',
    isOfficial: true,
    aiSummary: 'Official platform notice highlighting offline knowledge search, direct Google Maps navigation, and privacy controls.',
    createdAt: '2026-01-15T08:00:00.000Z',
    author: 'University Administration',
    authorRole: 'admin',
    isDemoSeed: true
  }
];

export const INITIAL_EVENTS: CampusEvent[] = [
  {
    id: 'evt-1',
    universityId: ABU_UNIVERSITY_ID,
    title: 'Open-Source Local AI & Campus Engineering Workshop',
    description: 'Hands-on session on running quantized Gemma models locally for offline academic research.',
    category: 'Workshop',
    location: 'Department of Computer Science Lab 2',
    startAt: '2026-02-14T10:00:00.000Z',
    endAt: '2026-02-14T13:00:00.000Z',
    organizer: 'Faculty of Physical Sciences',
    isOfficial: true,
    createdAt: '2026-01-20T09:00:00.000Z'
  },
  {
    id: 'evt-2',
    universityId: ABU_UNIVERSITY_ID,
    title: 'SIWES & Career Readiness Seminar',
    description: 'Guidance on ITF placement letters, CV structuring, and technical interview preparation for 300L students.',
    category: 'Career Fair',
    location: 'Multipurpose Hall (MPH)',
    startAt: '2026-02-22T11:00:00.000Z',
    endAt: '2026-02-22T14:30:00.000Z',
    organizer: 'Career & Counseling Directorate',
    isOfficial: true,
    createdAt: '2026-01-22T10:00:00.000Z'
  }
];

export const INITIAL_MARKETPLACE: MarketplaceListing[] = [
  {
    id: 'mkt-1',
    universityId: ABU_UNIVERSITY_ID,
    sellerId: 'sample-seller-1',
    sellerName: 'Campus Book Exchange',
    sellerReg: 'ABU-BOOK-01',
    title: 'Introduction to Algorithms (CLRS) — Study Copy',
    description: 'Clean hardcover study reference for COSC 201 & COSC 301 algorithms coursework.',
    category: 'Books',
    priceLabel: 'NGN 12,000',
    condition: 'Good',
    contactNote: 'Meet at Kashim Ibrahim Library main lobby during daytime hours.',
    status: 'active',
    reportsCount: 0,
    createdAt: '2026-01-20T12:00:00.000Z',
    isDemoSeed: true
  }
];

export const INITIAL_CV: CVData = {
  fullName: 'Student Name',
  email: 'student@university.edu',
  phone: '+234-000-000-0000',
  linkedin: 'linkedin.com/in/student-profile',
  github: 'github.com/student-profile',
  education: [
    {
      institution: 'Ahmadu Bello University, Zaria',
      degree: 'B.Sc. Computer Science',
      graduationYear: '2027',
      gpa: '0.00 / 5.00'
    }
  ],
  experience: [
    {
      title: 'Undergraduate Research & Software Project Contributor',
      company: 'Departmental Computing Lab',
      duration: '2026 - Present',
      bullets: [
        'Collaborated on offline-first academic tools using TypeScript, React, and local LLM inference.',
        'Documented technical architecture and test coverage for student-facing modules.'
      ]
    }
  ],
  projects: [
    {
      title: 'Offline Campus Study Companion',
      techStack: 'React, Vite, Tailwind CSS, IndexedDB, Local Gemma',
      description: 'Built an offline-first academic study tool supporting cached lecture summaries and practice quizzes.'
    }
  ],
  skills: ['TypeScript', 'React', 'Tailwind CSS', 'Python', 'Node.js', 'SQL', 'Git'],
  aiSuggestions: [
    'Update your CGPA after entering official semester course grades in the CGPA Calculator.',
    'Add measurable project outcomes or coursework milestones.'
  ]
};

export const CAREER_RECOMMENDATIONS: CareerRecommendation[] = [
  {
    roleTitle: 'AI Systems Engineer',
    matchScore: 94,
    industry: 'Artificial Intelligence & Edge Computing',
    averageSalary: 'Global Remote / Local Hybrid Competitive',
    requiredSkills: ['PyTorch/TensorFlow', 'Python / C++', 'ONNX / GGUF Quantization', 'Docker'],
    description: 'Designs and deploys efficient open-weight models on local edge devices and campus infrastructure.',
    roadmap: [
      'Master Python, Linux tooling, and local inference runtimes (Ollama, llama.cpp)',
      'Study INT4/INT8 quantization techniques and RAG retrieval grounding',
      'Build and benchmark an offline academic assistant'
    ]
  },
  {
    roleTitle: 'Full Stack Software Engineer',
    matchScore: 89,
    industry: 'Software Engineering & Civic Tech',
    averageSalary: 'Entry to Mid-Level Engineering Track',
    requiredSkills: ['TypeScript / React', 'Node.js / Express', 'PostgreSQL / IndexedDB', 'Testing'],
    description: 'Architects resilient offline-first web applications with secure server authorization and clean APIs.',
    roadmap: [
      'Build REST APIs with input validation, rate limiting, and hashed authentication',
      'Implement PWA service workers and IndexedDB offline sync queues',
      'Contribute to open-source university software projects'
    ]
  },
  {
    roleTitle: 'Data & Academic Systems Analyst',
    matchScore: 82,
    industry: 'Research, EdTech & Enterprise Analytics',
    averageSalary: 'Analytics & BI Career Track',
    requiredSkills: ['SQL', 'Python (Pandas)', 'Statistical Modeling', 'Data Visualization'],
    description: 'Analyzes institutional learning trends and builds transparent dashboards for educators.',
    roadmap: [
      'Master SQL aggregations and privacy-preserving reporting',
      'Create interactive visualizations with accessible UI design',
      'Document data provenance and quality assurance checks'
    ]
  }
];
