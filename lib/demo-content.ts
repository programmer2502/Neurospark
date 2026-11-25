export type ModuleKey = "autism" | "dyslexia";
export type QuestionKind = "choice" | "short" | "paragraph";

export type ConversationPrompt = {
  id: string;
  topic: string;
  question: string;
  kind: QuestionKind;
  options?: string[];
};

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

export const conversationPrompts: Record<ModuleKey, ConversationPrompt[]> = {
  autism: [
    { id: "autism-context", topic: "What prompted the conversation", question: "What first made you curious about your child's development?", kind: "paragraph" },
    { id: "autism-communication", topic: "Communication and interaction", question: "In everyday interactions, what have you noticed about how your child communicates or connects with others?", kind: "paragraph" },
    { id: "autism-contexts", topic: "Where it is noticed", question: "Where do you tend to notice this most? Choose the closest fit, or skip.", kind: "choice", options: ["Across different everyday settings", "Mostly in one particular setting", "It varies from day to day", "I'm not sure yet"] },
    { id: "autism-routines", topic: "Routines and interests", question: "Are there routines, repeated activities, or interests that feel important to describe? A few words are enough.", kind: "short" },
    { id: "autism-sensory", topic: "Sensory experiences", question: "Have you noticed particular sounds, textures, lights, or other sensory experiences your child enjoys or finds difficult?", kind: "paragraph" },
    { id: "autism-strengths", topic: "Strengths and support", question: "What is one activity, interest, or kind of support your child especially enjoys?", kind: "short" },
    { id: "autism-next", topic: "Anything else", question: "Is there anything else about your child's experiences or strengths you'd like included?", kind: "paragraph" },
  ],
  dyslexia: [
    { id: "dyslexia-context", topic: "What prompted the conversation", question: "What first made you curious about your child's reading or learning experiences?", kind: "paragraph" },
    { id: "dyslexia-reading", topic: "Reading experience", question: "How does your child usually feel about reading? Choose a close fit, or skip.", kind: "choice", options: ["Usually enjoys it", "Sometimes enjoys it, sometimes not", "Often finds it frustrating", "I'm not sure yet"] },
    { id: "dyslexia-words", topic: "Words and letters", question: "What, if anything, have you noticed about recognising letters or familiar words? A few words are enough.", kind: "short" },
    { id: "dyslexia-sounds", topic: "Sounds and spelling", question: "What have spelling, rhyming, or noticing sounds in words been like in everyday learning?", kind: "paragraph" },
    { id: "dyslexia-learning", topic: "Learning preferences", question: "Which ways of learning seem helpful or enjoyable? Choose any that fit.", kind: "choice", options: ["Listening and talking", "Pictures or diagrams", "Hands-on activities", "Reading together", "Something else / not sure"] },
    { id: "dyslexia-strengths", topic: "Strengths and interests", question: "Name one subject, activity, or interest your child feels confident or curious about.", kind: "short" },
    { id: "dyslexia-next", topic: "Anything else", question: "Is there anything else about your child's learning experiences or strengths you'd like included?", kind: "paragraph" },
  ],
};

export const conversationTopics: Record<ModuleKey, string[]> = {
  autism: conversationPrompts.autism.map((prompt) => prompt.question),
  dyslexia: conversationPrompts.dyslexia.map((prompt) => prompt.question),
};

export const initialGreeting =
  "Hello! Welcome to NeuroSpark. I'm your AI support assistant. I'm here to help you explore developmental observations and understand the support options available. I’m not a medical professional and can’t diagnose. Would you like to explore communication and social-development observations, or reading and learning-related observations?";

export const educationalGuides = {
  autism: {
    title: "Autism: a brief, respectful overview",
    facts: [
      "Autism is a developmental difference; people can have different communication, interaction, interests, routines, or sensory experiences.",
      "Autistic people are individuals. Experiences, strengths, preferences, and support needs vary; a short chat cannot determine whether someone is autistic.",
      "If you have questions about a child’s development, a qualified professional can discuss observations and next steps with the family.",
    ],
    source: "Centers for Disease Control and Prevention (CDC): About Autism Spectrum Disorder",
    url: "https://www.cdc.gov/autism/about/index.html",
  },
  dyslexia: {
    title: "Dyslexia: a brief, respectful overview",
    facts: [
      "Dyslexia is commonly described as a specific learning disability that affects word reading and/or spelling; people’s experiences differ.",
      "Reading difficulty does not define a person’s intelligence, interests, creativity, or potential.",
      "A qualified education or health professional can assess learning needs and discuss appropriate instruction and supports.",
    ],
    source: "International Dyslexia Association: Definition of Dyslexia",
    url: "https://dyslexiaida.org/definition-of-dyslexia/",
  },
} as const;

export const educationChartData = [
  { module: "Communication & development", label: "Communication", prompts: 1, color: "#5b91e8" },
  { module: "Communication & development", label: "Everyday context", prompts: 1, color: "#53b9c9" },
  { module: "Communication & development", label: "Routines & interests", prompts: 1, color: "#857fe0" },
  { module: "Communication & development", label: "Sensory experiences", prompts: 1, color: "#54a98c" },
  { module: "Communication & development", label: "Strengths & support", prompts: 2, color: "#e4a95c" },
  { module: "Reading & learning", label: "Reading experience", prompts: 1, color: "#5b91e8" },
  { module: "Reading & learning", label: "Words & letters", prompts: 1, color: "#53b9c9" },
  { module: "Reading & learning", label: "Sounds & spelling", prompts: 1, color: "#857fe0" },
  { module: "Reading & learning", label: "Learning preferences", prompts: 1, color: "#54a98c" },
  { module: "Reading & learning", label: "Strengths & interests", prompts: 2, color: "#e4a95c" },
] as const;