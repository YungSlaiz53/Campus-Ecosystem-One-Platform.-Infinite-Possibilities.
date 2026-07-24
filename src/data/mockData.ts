import {
  UserProfile,
  RewardPerk,
  LectureNote,
  ComplaintTicket,
  Building,
  CVData,
  CareerRecommendation
} from '../types';

export const INITIAL_USER: UserProfile = {
  id: "std-001",
  name: "Alex Vance",
  studentId: "U22CS1045",
  regNumber: "U22CS1045",
  password: "password123",
  role: "student",
  major: "Computer Science & AI",
  year: "Year 3 (Junior)",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=250&q=80",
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
  targetCgpa: 4.0,
  completedCredits: 0,
  remainingCredits: 120,
  unlockedBadges: [],
  rank: "Beginner",
  createdAt: "2026-01-15T08:00:00.000Z",
  lastLogin: new Date().toISOString(),
  status: "active",
  notifications: ["Welcome to Campus Ecosystem!", "Your complaint ticket #TCK-102 was updated."]
};

export const REWARD_PERKS: RewardPerk[] = [
  {
    id: "r1",
    title: "Library 24/7 VIP Study Pod Pass",
    description: "Get 5 hours priority reservation for private silent study pods in the Main Library.",
    pointsCost: 350,
    category: "library",
    icon: "BookOpen",
    code: "LIB-POD-8832"
  },
  {
    id: "r2",
    title: "Campus Cafeteria Meal Pass ($10)",
    description: "Redeemable at Student Union Food Court or Artisan Coffee Bar.",
    pointsCost: 500,
    category: "food",
    icon: "Coffee",
    code: "FOOD-MEAL-1029"
  },
  {
    id: "r3",
    title: "100 Free Campus Printing Credits",
    description: "Free high-res color or B&W printing across all lab printers.",
    pointsCost: 200,
    category: "printing",
    icon: "Printer",
    code: "PRNT-CRED-5541"
  },
  {
    id: "r4",
    title: "Campus Gym VIP Personal Locker",
    description: "1-month reserved locker & towel service at the Sports Complex.",
    pointsCost: 600,
    category: "recreation",
    icon: "Dumbbell",
    code: "GYM-LCK-9901"
  }
];

export const INITIAL_NOTES: LectureNote[] = [
  {
    id: "note-1",
    title: "CS301: Distributed Systems & Consensus Algorithms",
    subject: "Computer Science",
    uploadedAt: "2026-07-20",
    fileSize: "1.4 MB",
    content: `Distributed systems rely on consensus protocols like Raft and Paxos to ensure consistency across independent nodes. Raft simplifies consensus by breaking it down into Leader Election, Log Replication, and Safety. A leader is elected via randomized heartbeat timeouts. If a node loses heartbeats from the current leader, it becomes a candidate and requests votes from peers.

Log compaction via snapshotting prevents infinite log growth. Byzantine Fault Tolerance (BFT) addresses malicious or arbitrary node failures, requiring at least 3f + 1 total nodes to tolerate f faulty nodes. Network partitioning triggers split-brain scenarios if quorum size (n/2 + 1) is not strictly enforced.`,
    summary: "Comprehensive guide to distributed consensus algorithms, Raft leader election, Paxos consistency, and Byzantine Fault Tolerance (BFT) bounds.",
    keyConcepts: [
      "Raft Consensus Protocol",
      "Leader Election & Heartbeats",
      "Log Replication & Snapshotting",
      "Byzantine Fault Tolerance (3f + 1)",
      "Quorum Enforcement"
    ],
    quizzes: [
      {
        id: "quiz-101",
        noteId: "note-1",
        title: "Distributed Systems & Raft Consensus Quiz",
        subject: "Computer Science",
        pointsValue: 100,
        createdAt: "2026-07-20",
        questions: [
          {
            id: "q1",
            question: "In Raft consensus, how does a candidate node become a Leader?",
            options: [
              "By winning a vote from the majority quorum (n/2 + 1)",
              "By having the largest database capacity",
              "By pinging the server 100 times per second",
              "By manual administrator assignment"
            ],
            correctAnswerIndex: 0,
            explanation: "Raft requires receiving votes from a strict majority quorum of cluster nodes to guarantee safety."
          },
          {
            id: "q2",
            question: "How many total nodes are required in a Byzantine Fault Tolerant system to tolerate f faulty nodes?",
            options: [
              "2f + 1 nodes",
              "3f + 1 nodes",
              "f + 2 nodes",
              "4f nodes"
            ],
            correctAnswerIndex: 1,
            explanation: "BFT systems require at least 3f + 1 nodes to withstand f malicious or failing nodes."
          },
          {
            id: "q3",
            question: "What mechanism in Raft prevents node log files from growing indefinitely?",
            options: [
              "Manual log deletion",
              "Snapshotting & Log Compaction",
              "Rebooting cluster nodes daily",
              "Ignoring duplicate logs"
            ],
            correctAnswerIndex: 1,
            explanation: "Snapshotting writes the current state to disk and discards older log entries."
          }
        ]
      }
    ]
  },
  {
    id: "note-2",
    title: "EE210: Digital Signal Processing & FFT",
    subject: "Engineering",
    uploadedAt: "2026-07-18",
    fileSize: "2.1 MB",
    content: `The Discrete Fourier Transform (DFT) converts time-domain signals into frequency-domain spectrums with O(N^2) complexity. The Fast Fourier Transform (FFT), pioneered by Cooley and Tukey, reduces this complexity to O(N log N) using a divide-and-conquer butterfly structure.

Nyquist-Shannon Sampling Theorem dictates that to reconstruct a bandlimited signal without aliasing, the sampling frequency must exceed twice the maximum frequency component (Fs > 2 * Fmax). Low-pass anti-aliasing filters are placed prior to ADC sampling to attenuate high-frequency noise.`,
    summary: "Mathematical overview of DFT vs FFT algorithms, Cooley-Tukey butterfly operations, and Nyquist-Shannon sampling limits.",
    keyConcepts: [
      "Discrete Fourier Transform (DFT)",
      "Cooley-Tukey FFT O(N log N)",
      "Nyquist-Shannon Sampling Theorem",
      "Aliasing & Anti-aliasing Filters",
      "Time to Frequency Domain Conversion"
    ],
    quizzes: [
      {
        id: "quiz-102",
        noteId: "note-2",
        title: "Digital Signal Processing & Sampling Quiz",
        subject: "Engineering",
        pointsValue: 100,
        createdAt: "2026-07-18",
        questions: [
          {
            id: "q1",
            question: "What is the computational complexity of the Fast Fourier Transform (FFT)?",
            options: [
              "O(N^2)",
              "O(N log N)",
              "O(N^3)",
              "O(1)"
            ],
            correctAnswerIndex: 1,
            explanation: "FFT reduces the DFT matrix calculation from O(N^2) to O(N log N)."
          },
          {
            id: "q2",
            question: "If a signal contains maximum frequency Fmax = 12 kHz, what is the minimum Nyquist sampling rate?",
            options: [
              "12 kHz",
              "24 kHz",
              "48 kHz",
              "6 kHz"
            ],
            correctAnswerIndex: 1,
            explanation: "Nyquist frequency requirement is Fs > 2 * Fmax = 24 kHz."
          }
        ]
      }
    ]
  }
];

export const INITIAL_COMPLAINTS: ComplaintTicket[] = [
  {
    id: "TKT-8021",
    title: "Main Water Pipe Leak in Hostel Block B Restroom",
    description: "High pressure leak under 2nd floor sink causing standing water near electrical sockets. Poses a slipping hazard and potential short circuit risk.",
    category: "Facilities",
    urgency: "High",
    location: "Hostel Block B, Floor 2, East Restroom",
    reportedBy: "Alex Vance",
    reportedAt: "2026-07-23 09:15",
    status: "Technician Dispatched",
    aiSuggestedDepartment: "Estates & Plumbing Maintenance",
    aiEstimatedTurnaround: "2 hours",
    aiActionPlan: "1. Turn off main riser valve B2.\n2. Replace damaged PVC joint sealant.\n3. Dry electrical conduit box.",
    adminNotes: "Technician Marcus assigned. Emergency isolation valve closed.",
    upvotes: 18,
    hasUpvoted: false
  },
  {
    id: "TKT-8018",
    title: "Overheating Ceiling Projector in Science Auditorium A",
    description: "Projector shuts down after 15 minutes of lecture due to clogged cooling fan error. Bulb flickering during morning physics class.",
    category: "IT & Tech",
    urgency: "Medium",
    location: "Faculty of Science, Auditorium A",
    reportedBy: "Prof. Sarah Jenkins",
    reportedAt: "2026-07-22 14:30",
    status: "Under Review",
    aiSuggestedDepartment: "Campus AV Support",
    aiEstimatedTurnaround: "24 hours",
    aiActionPlan: "1. Clean thermal dust filters.\n2. Test lamp lumen output.\n3. Replace thermal paste on projector GPU.",
    upvotes: 7,
    hasUpvoted: false
  },
  {
    id: "TKT-8012",
    title: "Wi-Fi Access Point Dropping Connections in Library Study Hall",
    description: "AP-LIB-04 disconnects students every 10 minutes when room occupancy exceeds 40 students.",
    category: "IT & Tech",
    urgency: "Medium",
    location: "Main Library, 3rd Floor Quiet Zone",
    reportedBy: "Elena Rostova",
    reportedAt: "2026-07-21 11:00",
    status: "Resolved",
    aiSuggestedDepartment: "Network Infrastructure Team",
    aiEstimatedTurnaround: "12 hours",
    aiActionPlan: "Load balance wireless radios to 5GHz band and update firmware on Cisco AP-LIB-04.",
    adminNotes: "Firmware v4.2 patched. Band steering activated.",
    upvotes: 24,
    hasUpvoted: true
  }
];

export const CAMPUS_BUILDINGS: Building[] = [
  {
    id: "bld-1",
    name: "Faculty of Science & AI Center",
    code: "SCI",
    category: "Lecture",
    coordinates: [51.5074, -0.1278],
    description: "Modern 5-story facility housing Artificial Intelligence labs, Physics auditoriums, and Advanced Robotics workshops.",
    openingHours: "07:30 - 22:00 (Mon-Sat)",
    departments: ["Computer Science", "Physics", "Mathematics", "Data Science"],
    facilities: ["High-Perf Compute Cluster", "Cyber Cafe", "VR Experience Lab", "Lecture Halls 1-6"],
    occupancyStatus: "Moderate",
    image: "https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=600&q=80"
  },
  {
    id: "bld-2",
    name: "Central Academic Library",
    code: "LIB",
    category: "Library",
    coordinates: [51.5080, -0.1285],
    description: "State-of-the-art 24/7 library with 500k physical titles, digital research terminals, and silent pod study rooms.",
    openingHours: "24/7 (Student ID required after 22:00)",
    departments: ["Library Services", "Academic Research Support", "Archives"],
    facilities: ["Silent Study Pods", "3D Printing Lab", "Coffee Bar", "Group Discussion Rooms"],
    occupancyStatus: "Busy",
    image: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=600&q=80"
  },
  {
    id: "bld-3",
    name: "Student Union & Culinary Pavilion",
    code: "SUB",
    category: "Food",
    coordinates: [51.5068, -0.1265],
    description: "The social heartbeat of campus featuring student dining, career center, campus store, and event amphitheater.",
    openingHours: "08:00 - 23:00 (Daily)",
    departments: ["Student Affairs", "Career Services", "Clubs & Societies"],
    facilities: ["Food Court", "Co-Working Hub", "Student Lounge", "ATM & Campus Bank"],
    occupancyStatus: "Full",
    image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"
  },
  {
    id: "bld-4",
    name: "Hostel Quadrangle (Blocks A-D)",
    code: "HST",
    category: "Hostel",
    coordinates: [51.5060, -0.1290],
    description: "On-campus student residence halls equipped with high-speed fiber internet, laundromats, and communal kitchens.",
    openingHours: "24/7 Resident Access",
    departments: ["Hostel Administration", "Housing & Welfare"],
    facilities: ["Laundry Rooms", "Communal Kitchens", "Courtyard Garden", "Security Desk"],
    occupancyStatus: "Low",
    image: "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=600&q=80"
  },
  {
    id: "bld-5",
    name: "Sports Complex & Aquatics Center",
    code: "REC",
    category: "Recreation",
    coordinates: [51.5085, -0.1260],
    description: "Olympic-sized swimming pool, indoor basketball courts, cardio gym, and outdoor track field.",
    openingHours: "06:00 - 22:00 (Daily)",
    departments: ["Athletics & Physical Education"],
    facilities: ["Gym & Weights", "Swimming Pool", "Basketball Courts", "Sauna & Lockers"],
    occupancyStatus: "Moderate",
    image: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80"
  },
  {
    id: "bld-6",
    name: "University Administration & Registry",
    code: "ADM",
    category: "Admin",
    coordinates: [51.5090, -0.1270],
    description: "Central administrative building handling admissions, transcripts, tuition payments, and international student affairs.",
    openingHours: "09:00 - 17:00 (Mon-Fri)",
    departments: ["Registry", "Bursary", "Financial Aid", "International Office"],
    facilities: ["Help Desk", "Transcript Office", "Vice Chancellor Office"],
    occupancyStatus: "Low",
    image: "https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=600&q=80"
  }
];

export const INITIAL_CV: CVData = {
  fullName: "Alex Vance",
  email: "alex.vance@university.edu",
  phone: "+1 (555) 019-2831",
  linkedin: "linkedin.com/in/alexvance-ai",
  github: "github.com/alexvance",
  education: [
    {
      institution: "State University of Technology",
      degree: "B.S. Computer Science & Artificial Intelligence",
      graduationYear: "2027",
      gpa: "3.42 / 4.0"
    }
  ],
  experience: [
    {
      title: "Undergraduate AI Research Assistant",
      company: "Campus AI & Machine Perception Lab",
      duration: "Jan 2026 - Present",
      bullets: [
        "Architected offline quantized model inference pipelines using Ollama & C++ backends.",
        "Engineered synthetic dataset augmentation increasing model precision by 14.2%.",
        "Co-authored research paper on localized edge computing for university campus IoT networks."
      ]
    },
    {
      title: "Software Engineering Intern",
      company: "Nexus Cloud Systems",
      duration: "Jun 2025 - Aug 2025",
      bullets: [
        "Developed responsive React micro-frontend components serving 45,000 active monthly users.",
        "Optimized client state caching reducing API latency by 35ms."
      ]
    }
  ],
  projects: [
    {
      title: "Campus Ecosystem Super App",
      techStack: "React, Vite, Tailwind CSS, IndexedDB, Ollama Gemma 4",
      description: "Built an offline-first university super app with AI lecture notes parsing, facility complaint auto-routing, and interactive campus map navigation."
    }
  ],
  skills: [
    "TypeScript",
    "React / Vite",
    "Tailwind CSS",
    "Python & PyTorch",
    "Node.js & Express",
    "Ollama / LLMs",
    "Docker",
    "Git & CI/CD"
  ],
  aiSuggestions: [
    "Add quantifiable impact metrics to your software intern experience bullet points.",
    "Highlight experience with IndexedDB or local storage performance optimization.",
    "Include relevant coursework in Distributed Systems or Machine Learning."
  ]
};

export const CAREER_RECOMMENDATIONS: CareerRecommendation[] = [
  {
    roleTitle: "AI Systems Engineer",
    matchScore: 94,
    industry: "Artificial Intelligence & Edge Computing",
    averageSalary: "$115,000 - $155,000 / yr",
    requiredSkills: ["PyTorch/TensorFlow", "C++ / Rust", "ONNX Runtime", "Model Quantization", "Docker"],
    description: "Designs and deploys high-performance neural networks on local edge devices, smartphones, and embedded hardware.",
    roadmap: [
      "Master C++ memory management and CUDA GPU execution",
      "Study INT8 & FP16 quantization techniques with Ollama and GGML",
      "Build an edge AI audio/vision prototype on Raspberry Pi or Jetson Nano"
    ]
  },
  {
    roleTitle: "Full Stack Cloud Architect",
    matchScore: 89,
    industry: "Enterprise Software & SaaS",
    averageSalary: "$110,000 - $145,000 / yr",
    requiredSkills: ["React / Next.js", "Node.js / Express", "PostgreSQL / DynamoDB", "Kubernetes", "AWS / GCP"],
    description: "Architects scalable full-stack applications with robust offline sync and real-time backend capabilities.",
    roadmap: [
      "Deep dive into microservices and event-driven architecture",
      "Earn AWS Certified Solutions Architect or GCP Associate Engineer credential",
      "Contribute to open-source developer toolkits"
    ]
  },
  {
    roleTitle: "Product Data Analyst & Strategist",
    matchScore: 82,
    industry: "Tech Product & Finance",
    averageSalary: "$90,000 - $125,000 / yr",
    requiredSkills: ["SQL Advanced", "Python (Pandas/Polars)", "A/B Testing", "Tableau / Recharts", "Product Analytics"],
    description: "Leverages quantitative data analysis and machine learning models to drive user retention and product strategy.",
    roadmap: [
      "Master complex SQL window functions and cohort analysis",
      "Conduct data-driven product tear-downs for top apps",
      "Build interactive dashboard portfolios using Recharts or Streamlit"
    ]
  }
];
