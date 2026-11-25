export type ModuleKey = "autism" | "dyslexia";

export type Professional = {
  id: string;
  name: string;
  initials: string;
  specialty: string;
  qualifications: string;
  experience: string;
  languages: string[];
  fee: number;
  color: string;
  availability: string;
  about: string;
};

export const professionals: Professional[] = [
  {
    id: "ananya-rao",
    name: "Dr. Ananya Rao",
    initials: "AR",
    specialty: "Child development",
    qualifications: "Demo profile · credentials not verified",
    experience: "12 years (demo)",
    languages: ["English", "Hindi", "Kannada"],
    fee: 1200,
    color: "lavender",
    availability: "Today, 4:30 PM",
    about:
      "A fictional demonstration profile showing how a child-development professional listing may appear. This profile is not a real provider.",
  },
  {
    id: "kabir-mehta",
    name: "Dr. Kabir Mehta",
    initials: "KM",
    specialty: "Paediatric psychology",
    qualifications: "Demo profile · credentials not verified",
    experience: "9 years (demo)",
    languages: ["English", "Hindi", "Gujarati"],
    fee: 1500,
    color: "mint",
    availability: "Tomorrow, 11:00 AM",
    about:
      "A fictional demonstration profile for a paediatric psychology consultation. No real appointment or clinical service is offered.",
  },
  {
    id: "meera-iyer",
    name: "Meera Iyer",
    initials: "MI",
    specialty: "Special educator",
    qualifications: "Demo profile · credentials not verified",
    experience: "7 years (demo)",
    languages: ["English", "Tamil"],
    fee: 900,
    color: "peach",
    availability: "Friday, 2:00 PM",
    about:
      "A fictional special-educator listing used only to demonstrate directory and booking interactions.",
  },
];

export const conversationTopics: Record<ModuleKey, string[]> = {
  autism: [
    "What first made you curious about your child's development?",
    "Could you describe what you've noticed during everyday conversations or social interactions?",
    "Have you noticed any routines, repeated activities, or preferences that feel important to understand?",
    "Are there sounds, textures, or other sensory experiences your child seems to respond to in a particular way?",
    "What kinds of play, activities, or settings does your child enjoy most?",
    "Is there anything else about your child's development or strengths that you'd like to include?",
  ],
  dyslexia: [
    "What first made you curious about your child's reading or learning experiences?",
    "How does your child usually feel when reading, whether independently or together with someone?",
    "Have you noticed anything about recognising letters, sounds, or familiar words?",
    "What have spelling and writing activities been like for your child?",
    "Are there particular ways of learning or activities that seem to work especially well for them?",
    "Is there anything else about your child's learning strengths or experiences you'd like to share?",
  ],
};

export const initialGreeting =
  "Hello! Welcome to NeuroSpark. I'm your AI support assistant. I'm here to help you explore developmental observations and understand the support options available. I’m not a medical professional and can’t diagnose. Would you like to explore communication and social-development observations, or reading and learning-related observations?";