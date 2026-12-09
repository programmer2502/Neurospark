"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Bell, BookOpen, BookOpenCheck,
  CalendarDays, CheckCircle2, ChevronDown, Clock3, Download, FileText,
  HeartHandshake, Home, LockKeyhole, LogOut, MessageCircle, Mic, MicOff,
  MoreHorizontal, Pause, Play, RefreshCw, Search, Send, Settings2, ShieldAlert,
  ShieldCheck, Sparkles, Trash2, Video, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import OrganicScene from "@/components/organic-scene-loader";
import EducationInsights from "./education-insights";
import type { ObservationItem } from "@/lib/ai/memory";
import {
  conversationPrompts, initialGreeting, professionals,
  type ConversationPrompt, type ModuleKey, type Professional,
} from "@/lib/demo-content";

type View = "home" | "dashboard" | "chat" | "summary" | "directory" | "booking" | "consultation" | "settings";
type Message = { role: "assistant" | "user"; content: string; time: string; prompt?: ConversationPrompt; tag?: string };
type Appointment = { id: string; professional: string; date: string; slot: string; type: string; fee: number; status: string; payment: string };
type BookingStep = 1 | 2 | 3;
type PendingTurn = {
  answer: string;
  skipped: boolean;
  intent: "answer" | "question";
  stepIndex: number;
  isAnsweringFollowUp: boolean;
  questionText: string;
};
type ChatApiResponse = {
  reply?: string;
  observations?: ObservationItem[];
  followUpQuestion?: string | null;
  advanceCoreStep?: boolean;
  nextPrompt?: ConversationPrompt | null;
  safetyStatus?: "normal" | "diagnostic_boundary" | "emergency" | "clarification_needed";
  mode?: "openrouter-llm" | "demo" | "safety-gate";
  providerMeta?: { modelUsed?: string | null; modelRequested?: string; requestId?: string | null } | null;
  sessionMemory?: { observations?: ObservationItem[]; askedFollowUps?: string[] };
  error?: string;
  errorCode?: string;
  canUseDemoFallback?: boolean;
};

const nowTime = () => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date());
const indiaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const newSessionUuid = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "00000000-0000-4000-8000-000000000000");

function Brand() {
  return <div className="brand"><div className="brand-mark"><Sparkles aria-hidden="true" /></div><span>neuro<span>spark</span></span></div>;
}

function IconBox({ children }: { children: React.ReactNode }) {
  return <div className="icon-box" aria-hidden="true">{children}</div>;
}

export default function NeuroSparkApp() {
  const reduceMotion = useReducedMotion();
  const [view, setView] = useState<View>("home");
  const [modal, setModal] = useState<"signin" | "consent" | null>(null);
  const [demoUser, setDemoUser] = useState(false);
  const [toast, setToast] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [module, setModule] = useState<ModuleKey | null>(null);
  const [pendingModule, setPendingModule] = useState<ModuleKey>("autism");
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: initialGreeting, time: nowTime() }]);
  const [responses, setResponses] = useState<string[]>([]);
  const [observations, setObservations] = useState<ObservationItem[]>([]);
  const [askedFollowUps, setAskedFollowUps] = useState<string[]>([]);
  const [activeFollowUp, setActiveFollowUp] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [input, setInput] = useState("");
  const [askingQuestion, setAskingQuestion] = useState(false);
  const [typing, setTyping] = useState(false);
  const [paused, setPaused] = useState(false);
  const [modePreference, setModePreference] = useState<"auto" | "demo">("auto");
  const [activeMode, setActiveMode] = useState<"openrouter-llm" | "demo" | "safety-gate">("openrouter-llm");
  const [aiMode, setAiMode] = useState("Live AI · OpenRouter (openrouter/free)");
  const [chatError, setChatError] = useState<string | null>(null);
  const [pendingTurn, setPendingTurn] = useState<PendingTurn | null>(null);
  const [emergencyNotice, setEmergencyNotice] = useState(false);
  const [filter, setFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("All languages");
  const [feeFilter, setFeeFilter] = useState("Any fee");
  const [selectedProfessional, setSelectedProfessional] = useState<Professional>(professionals[0]);
  const [bookingStep, setBookingStep] = useState<BookingStep>(1);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [consultType, setConsultType] = useState("Video consultation");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [callActive, setCallActive] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [consultDraft, setConsultDraft] = useState("");
  const [consultMessages, setConsultMessages] = useState<{ text: string; own: boolean }[]>([]);
  const [showAllFaq, setShowAllFaq] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSessionId(newSessionUuid());
    setDemoUser(localStorage.getItem("neurospark-demo-session") === "active");
    try { setAppointments(JSON.parse(localStorage.getItem("neurospark-demo-appointments") || "[]") as Appointment[]); } catch { setAppointments([]); }
    setAppointmentDate(indiaDate(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!callActive) return;
    const timer = window.setInterval(() => setCallSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [callActive]);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [messages, typing]);

  const visibleProfessionals = useMemo(() => professionals.filter((person) => {
    const matchesText = `${person.name} ${person.specialty}`.toLowerCase().includes(filter.toLowerCase());
    const matchesLanguage = languageFilter === "All languages" || person.languages.includes(languageFilter);
    const matchesFee = feeFilter === "Any fee" || (feeFilter === "Under ₹1,000" ? person.fee < 1000 : person.fee >= 1000);
    return matchesText && matchesLanguage && matchesFee;
  }), [filter, languageFilter, feeFilter]);

  const updateAppointments = (next: Appointment[]) => {
    setAppointments(next);
    localStorage.setItem("neurospark-demo-appointments", JSON.stringify(next));
  };

  const goTo = (next: View) => {
    if (next !== "home" && !demoUser) { setModal("signin"); return; }
    setView(next);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  };

  const clearChatMemory = useCallback((resetModule: ModuleKey | null) => {
    if (sessionId) {
      void fetch("/api/ai/chat", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }).catch(() => null);
    }
    setSessionId(newSessionUuid());
    setModule(resetModule);
    setStepIndex(0);
    setResponses([]);
    setObservations([]);
    setAskedFollowUps([]);
    setActiveFollowUp(null);
    setPaused(false);
    setEmergencyNotice(false);
    setAskingQuestion(false);
    setChatError(null);
    setPendingTurn(null);
    setInput("");
    setMessages(
      resetModule
        ? [
            { role: "assistant", content: initialGreeting, time: nowTime() },
            { role: "assistant", content: conversationPrompts[resetModule][0].question, time: nowTime(), prompt: conversationPrompts[resetModule][0] },
          ]
        : [{ role: "assistant", content: initialGreeting, time: nowTime() }],
    );
  }, [sessionId]);

  const startFlow = (kind: ModuleKey) => {
    clearChatMemory(kind);
    setView("chat");
    setModal(null);
  };

  const beginFlow = (kind: ModuleKey) => startFlow(kind);

  const beginWithConsent = (kind: ModuleKey) => {
    setPendingModule(kind);
    setModal("consent");
  };

  const submitTurn = useCallback(async (
    turn: PendingTurn,
    overrideMode?: "auto" | "demo",
    appendUserBubble = true,
  ) => {
    if (!module || typing) return;
    const currentPrompt = conversationPrompts[module][turn.stepIndex];
    if (!currentPrompt) return;
    const activeSid = sessionId || newSessionUuid();
    if (!sessionId) setSessionId(activeSid);

    const nextMessages: Message[] = appendUserBubble
      ? [...messages, { role: "user", content: turn.skipped ? "I’d like to skip this question." : turn.answer, time: nowTime() }]
      : messages;
    if (appendUserBubble) {
      setMessages(nextMessages);
      setInput("");
      setAskingQuestion(false);
    }
    setChatError(null);
    setPendingTurn(null);
    setTyping(true);

    const effectivePreference = overrideMode ?? modePreference;
    try {
      const coreResponses = responses
        .map((entry, idx) => ({
          stepIndex: idx,
          topic: conversationPrompts[module][idx]?.topic ?? `Step ${idx + 1}`,
          answer: entry,
        }))
        .filter((item) => item.answer);

      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSid,
          module,
          intent: turn.intent,
          question: turn.questionText,
          answer: turn.skipped ? "" : turn.answer,
          skipped: turn.skipped,
          stepIndex: turn.stepIndex,
          isAnsweringFollowUp: turn.isAnsweringFollowUp,
          modePreference: effectivePreference,
          history: nextMessages.slice(0, -1).slice(-12).map(({ role, content }) => ({ role, content })),
          clientMemory: {
            coreResponses,
            observations,
            askedFollowUps,
          },
        }),
      });

      const result = (await response.json().catch(() => ({}))) as ChatApiResponse;
      if (!response.ok) {
        setPendingTurn(turn);
        setChatError(result.error || `Request failed (HTTP ${response.status}).`);
        return;
      }

      const mode = result.mode ?? "demo";
      setActiveMode(mode);
      if (mode === "openrouter-llm") {
        const modelLabel = result.providerMeta?.modelUsed || result.providerMeta?.modelRequested || "openrouter/free";
        setAiMode(`Live AI · OpenRouter (${modelLabel})`);
      } else if (mode === "safety-gate") {
        setAiMode("Urgent-care safety pause");
      } else {
        setAiMode("Demo Mode · rule-based responses");
      }

      if (result.sessionMemory?.observations) setObservations(result.sessionMemory.observations);
      else if (result.observations) setObservations(result.observations);
      if (result.sessionMemory?.askedFollowUps) setAskedFollowUps(result.sessionMemory.askedFollowUps);

      if (turn.intent === "answer") {
        const nextResponses = [...responses];
        if (turn.skipped) {
          if (!nextResponses[turn.stepIndex]) nextResponses[turn.stepIndex] = "Skipped by caregiver";
        } else if (result.safetyStatus !== "diagnostic_boundary" && result.safetyStatus !== "emergency") {
          nextResponses[turn.stepIndex] =
            turn.isAnsweringFollowUp && nextResponses[turn.stepIndex]
              ? `${nextResponses[turn.stepIndex]} (Follow-up: ${turn.answer})`
              : turn.answer;
        }
        setResponses(nextResponses);
      }

      const added: Message[] = [
        ...nextMessages,
        {
          role: "assistant",
          content: result.reply || "Thank you for sharing that with me.",
          time: nowTime(),
          tag: mode === "demo" ? "Demo mode" : undefined,
        },
      ];

      if (result.safetyStatus === "emergency") {
        setEmergencyNotice(true);
        setPaused(true);
        setActiveFollowUp(null);
        setMessages(added);
        return;
      }

      if (result.followUpQuestion && turn.intent === "answer") {
        setActiveFollowUp(result.followUpQuestion);
        added.push({
          role: "assistant",
          content: result.followUpQuestion,
          time: nowTime(),
          tag: "Adaptive follow-up",
        });
      } else if (result.advanceCoreStep && turn.intent === "answer") {
        setActiveFollowUp(null);
        if (result.nextPrompt) {
          added.push({
            role: "assistant",
            content: result.nextPrompt.question,
            time: nowTime(),
            prompt: result.nextPrompt,
          });
          setStepIndex(turn.stepIndex + 1);
        } else {
          setStepIndex(conversationPrompts[module].length);
          setMessages(added);
          setView("summary");
          return;
        }
      }
      setMessages(added);
    } catch {
      setPendingTurn(turn);
      setChatError("Could not reach the NeuroSpark server. Check your connection and retry, or switch to Demo Mode.");
    } finally {
      setTyping(false);
    }
  }, [askedFollowUps, messages, modePreference, module, observations, responses, sessionId, typing]);

  const advanceConversation = useCallback(async (answer: string, skipped = false, intent: "answer" | "question" = "answer") => {
    if (!module || typing || paused) return;
    const currentPrompt = conversationPrompts[module][stepIndex];
    if (!currentPrompt) return;
    await submitTurn(
      {
        answer,
        skipped,
        intent,
        stepIndex,
        isAnsweringFollowUp: intent === "answer" && Boolean(activeFollowUp),
        questionText: activeFollowUp || currentPrompt.question,
      },
      undefined,
      true,
    );
  }, [activeFollowUp, module, paused, stepIndex, submitTurn, typing]);

  const sendMessage = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    void advanceConversation(trimmed, false, askingQuestion ? "question" : "answer");
  };

  const submitSignIn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDemoUser(true);
    localStorage.setItem("neurospark-demo-session", "active");
    setModal(null);
    setView("dashboard");
    setToast("Demo session started. No account or password was created.");
  };

  const downloadReport = async () => {
    try {
      const response = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ module: module ?? "autism", responses }) });
      if (!response.ok) throw new Error("Report could not be generated.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = "neurospark-demo-summary.pdf"; link.click(); URL.revokeObjectURL(url);
      setToast("Your descriptive demo report has downloaded.");
    } catch { setToast("Report download is unavailable right now. Please try again."); }
  };

  const openBooking = (person: Professional) => {
    setSelectedProfessional(person); setBookingStep(1); setSelectedSlot(""); setView("booking");
  };

  const reserveSlot = async () => {
    if (!selectedSlot || !appointmentDate) { setToast("Choose a date and time first."); return; }
    setBookingBusy(true);
    try {
      const response = await fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ professionalId: selectedProfessional.id, date: appointmentDate, slot: selectedSlot, type: consultType }) });
      const data = await response.json() as { id?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "That time is no longer available.");
      const appointment: Appointment = { id: data.id || `DEMO-${Date.now()}`, professional: selectedProfessional.name, date: appointmentDate, slot: selectedSlot, type: consultType, fee: selectedProfessional.fee, status: "Pending demo payment", payment: "Not paid" };
      updateAppointments([appointment, ...appointments]); setBookingStep(3);
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not reserve this time."); }
    finally { setBookingBusy(false); }
  };

  const completeDemoPayment = () => {
    if (!appointments[0]) return;
    updateAppointments([{ ...appointments[0], status: "Confirmed · demo", payment: "Demo only · no charge" }, ...appointments.slice(1)]);
    setView("dashboard"); setToast("Demo booking confirmed. No payment was collected.");
  };

  const startConsultation = () => {
    if (appointments[0]) {
      const booked = professionals.find((person) => person.name === appointments[0].professional);
      if (booked) setSelectedProfessional(booked);
    }
    setCallActive(true);
    setCallSeconds(0);
    setView("consultation");
  };

  const pageTransition = reduceMotion ? { duration: 0 } : { duration: 0.28, ease: "easeOut" as const };
  const activePrompt = module ? conversationPrompts[module][stepIndex] ?? null : null;

  return (
    <div className="site-shell">
      <header className="topbar">
        <button className="text-button" aria-label="NeuroSpark home" onClick={() => setView("home")}><Brand /></button>
        {view === "home" ? <nav className="nav-links" aria-label="Main navigation">
          <a href="#home">Home</a><a href="#how">How it works</a><a href="#support">Explore support</a><a href="#professionals" onClick={(event) => { event.preventDefault(); goTo("directory"); }}>Professionals</a><a href="#about">About</a>
        </nav> : <div className="nav-links"><span>Support, at your pace</span><span className="demo-chip">DEMO EXPERIENCE</span></div>}
        <div className="top-actions">
          {demoUser ? <><button className="text-button" onClick={() => goTo("dashboard")}>My space</button><button className="button small secondary" onClick={() => { localStorage.removeItem("neurospark-demo-session"); clearChatMemory(null); setDemoUser(false); setView("home"); setToast("Demo session ended and conversation memory cleared."); }}><LogOut /> Sign out</button></> : <><button className="text-button" onClick={() => setModal("signin")}>Sign in</button><button className="button small" onClick={() => setModal("signin")}>Get started <ArrowRight /></button></>}
        </div>
      </header>

      <AnimatePresence mode="wait">
        {view === "home" ? <motion.main key="home" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={pageTransition}>
          <section className="hero" id="home">
            <div className="hero-copy">
              <span className="eyebrow"><i className="dot" /> GENTLE GUIDANCE, THOUGHTFULLY DESIGNED</span>
              <h1>Every little detail deserves to be <em>understood.</em></h1>
              <p>Explore developmental observations through supportive AI conversations and connect with professionals who can guide your next steps.</p>
              <div className="hero-actions"><button className="button" onClick={() => setModal("signin")}>Get started <ArrowRight /></button><a className="button ghost" href="#how">Explore NeuroSpark <ArrowRight /></a></div>
              <div className="trust-line"><ShieldCheck /><span>Caregiver-led · Supportive, never diagnostic · Your journey, your pace</span></div>
            </div>
            <div className="hero-art"><div className="orbit one" /><div className="orbit two" /><OrganicScene />
              <div className="float-note note-a"><strong><i className="tiny-icon"><HeartHandshake /></i>A softer starting point</strong>Thoughtful support, one step at a time</div>
              <div className="float-note note-b"><strong><i className="tiny-icon"><Sparkles /></i>Made for real conversations</strong>Curiosity without labels</div>
            </div>
          </section>
          <div className="trust-strip"><strong>Thoughtful by design</strong><span>Supportive conversations</span><span>Caregiver-led pace</span><span>Professionals when you&apos;re ready</span><span>Clear demo boundaries</span></div>
          <section className="section" id="how"><div className="section-heading"><span className="eyebrow">A CALMER WAY FORWARD</span><h2>Small steps can make room for clarity.</h2><p>NeuroSpark helps you organise what you’ve noticed, then explore possible next steps without pressure or conclusions.</p></div>
            <div className="steps-grid">{[{ n: "01", title: "Start with what you've noticed", text: "A gentle, private-feeling conversation gives you space to share in your own words." }, { n: "02", title: "See your story, clearly", text: "Review a neutral summary of what you shared, including topics you chose to skip." }, { n: "03", title: "Choose what feels right", text: "Explore fictional demo professionals and a sample booking flow—or simply pause." }].map((item) => <article className="step-card" key={item.n}><div className="step-number">{item.n}</div><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
          </section>
          <section className="feature-band" id="support"><div><span className="eyebrow" style={{ color: "#c8e8ff" }}>A SUPPORTIVE AI COMPANION</span><h2>Begin with a conversation, not a checklist.</h2><p>Share observations at your own pace. Our demonstration assistant listens, asks one gentle question at a time, and helps you reflect—without screening or diagnosis.</p><button className="button" onClick={() => { if (!demoUser) setModal("signin"); else beginWithConsent("autism"); }}>Meet your AI support assistant <ArrowRight /></button></div><div className="feature-orb" aria-hidden="true" /></section>
          <section className="section"><div className="section-heading"><span className="eyebrow">EXPLORE AT YOUR OWN PACE</span><h2>Two thoughtful ways to begin.</h2><p>These prototype conversation flows are for demonstration and reflection only. They are not validated instruments.</p></div>
            <div className="steps-grid"><article className="step-card"><div className="step-number"><HeartHandshake /></div><h3>Communication & social development</h3><p>A caregiver-led conversation about everyday communication, play, preferences, routines and sensory experiences.</p><button className="button small secondary" style={{ marginTop: 16 }} onClick={() => demoUser ? beginWithConsent("autism") : setModal("signin")}>Explore this topic <ArrowRight /></button></article><article className="step-card"><div className="step-number"><BookOpenCheck /></div><h3>Reading & learning experiences</h3><p>Reflect on reading, letters, sounds, spelling, learning preferences and the strengths you see.</p><button className="button small secondary" style={{ marginTop: 16 }} onClick={() => demoUser ? beginWithConsent("dyslexia") : setModal("signin")}>Explore this topic <ArrowRight /></button></article><article className="step-card"><div className="step-number"><ShieldCheck /></div><h3>People, when you’re ready</h3><p>Browse clearly labelled fictional profiles and see how a consultation booking could work.</p><button className="button small secondary" style={{ marginTop: 16 }} onClick={() => goTo("directory")}>Explore professionals <ArrowRight /></button></article></div>
          </section>
          <section className="section" id="about"><div className="section-heading"><span className="eyebrow">BUILT AROUND YOUR FAMILY</span><h2>Helpful, human, and honest about its limits.</h2><p>NeuroSpark is a college-project demonstration. It is not a healthcare service, diagnostic tool, or substitute for professional care.</p></div><div className="benefit-grid">{[{ icon: <MessageCircle />, title: "A conversation that listens", text: "Free-text answers, gentle prompts, and the freedom to skip or pause." }, { icon: <FileText />, title: "A summary you can review", text: "A descriptive recap of your own words—never a risk score or diagnosis." }, { icon: <LockKeyhole />, title: "Sensitive by default", text: "Avoid names and identifying details. This demo stores activity only in this browser." }].map((item) => <article className="benefit-card" key={item.title}><IconBox>{item.icon}</IconBox><h3>{item.title}</h3><p>{item.text}</p></article>)}</div></section>
          <section className="section" id="faqs"><div className="section-heading"><span className="eyebrow">GOOD TO KNOW</span><h2>Questions, answered gently.</h2></div><div className="faq-list">{[{ q: "Can NeuroSpark tell me whether my child has a condition?", a: "No. NeuroSpark does not diagnose, screen, estimate risk, or replace a qualified professional. The conversation and summary are demonstration-only." }, { q: "Are the professionals real?", a: "No. Every listed professional and appointment slot is fictional and labelled for demonstration. No real appointment or consultation takes place." }, { q: "Does this demonstration collect my child's information?", a: "Please do not enter identifying or sensitive details. The current demo keeps conversation and booking state in page memory or browser storage and does not provide production-grade privacy controls." },...(showAllFaq ? [{ q: "Is payment collected?", a: "No. The booking checkout is a clearly labelled simulation. It does not collect card details or charge money." }, { q: "What if I need help now?", a: "Please speak with a qualified paediatrician, psychologist, or special educator. If there is an urgent safety concern, contact your local emergency service." }] : [])].map((faq) => <details key={faq.q}><summary>{faq.q}</summary><p>{faq.a}</p></details>)}<button className="text-button" style={{ display: "block", margin: "13px auto" }} onClick={() => setShowAllFaq(!showAllFaq)}>{showAllFaq ? "Show fewer questions" : "View all FAQs"} <ChevronDown size={14} /></button></div></section>
          <EducationInsights />
          <footer className="footer"><Brand /><span>© 2026 NeuroSpark · College project demonstration</span><span>Not a diagnostic or medical service.</span></footer>
        </motion.main> : <motion.div key="app" initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={pageTransition} className="app-shell">
          <aside className="sidebar" aria-label="Workspace navigation"><div className="sidebar-label">Your space</div>
            {[{ id: "dashboard" as View, icon: <Home />, text: "Overview" }, { id: "chat" as View, icon: <MessageCircle />, text: "AI conversations" }, { id: "directory" as View, icon: <HeartHandshake />, text: "Professionals" }, { id: "booking" as View, icon: <CalendarDays />, text: "Appointments" }, { id: "settings" as View, icon: <Settings2 />, text: "Profile & settings" }].map((item) => <button key={item.id} className={`side-item ${view === item.id ? "active" : ""}`} onClick={() => item.id === "chat" ? beginWithConsent("autism") : item.id === "booking" && appointments.length ? startConsultation() : goTo(item.id)}>{item.icon}{item.text}</button>)}
            <div className="sidebar-label" style={{ marginTop: 15 }}>Safety</div><div style={{ padding: "8px 11px", color: "#8897a8", fontSize: 9, lineHeight: 1.65 }}>This is a non-clinical demo. Please avoid sharing names or identifying details.</div>
          </aside>
          <main className="main-panel">
            {view === "dashboard" && <Dashboard appointments={appointments} onStart={(kind) => beginWithConsent(kind)} onDirectory={() => goTo("directory")} onHistory={() => goTo("summary")} onAppointment={startConsultation} onNotify={() => setToast("No new notifications in this demo.")} />}
            {view === "chat" && <section><div className="view-header"><div><h1>A thoughtful conversation</h1><p>One question at a time. Skip or pause whenever you like.</p></div><div className="progress-wrap"><span>{module === "dyslexia" ? "Reading & learning" : module === "autism" ? "Communication & development" : "Choose a topic"}</span><div className="progress-track"><i style={{ width: `${Math.min(100, (stepIndex / 7) * 100)}%` }} /></div><span>{Math.min(stepIndex + 1, 7)} / 7</span></div></div>
              <div className="demo-banner" style={{ marginBottom: 13 }}>PROTOTYPE DEMONSTRATION ITEMS — NOT A VALIDATED INSTRUMENT. This assistant cannot diagnose. Avoid sharing names, birth dates, or other identifying details.</div>
              <div className="chat-card"><div className="chat-header"><div className="chat-title"><IconBox><Sparkles /></IconBox><div><h3>NeuroSpark support assistant</h3><p style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 2 }}><span className={`mode-pill ${activeMode === "openrouter-llm" ? "live" : activeMode === "safety-gate" ? "safety" : "demo"}`}>{aiMode}</span><span>· Not a medical professional</span></p></div></div><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><button className="button ghost small" onClick={() => { const nextPref = modePreference === "demo" ? "auto" : "demo"; setModePreference(nextPref); setActiveMode(nextPref === "demo" ? "demo" : "openrouter-llm"); setAiMode(nextPref === "demo" ? "Demo Mode · rule-based responses" : "Live AI · OpenRouter (openrouter/free)"); setToast(nextPref === "demo" ? "Switched to Demo Mode." : "Switched to Live OpenRouter AI."); }}>{modePreference === "demo" ? "Use Live AI" : "Demo Mode"}</button><button className="button ghost small" aria-label={paused ? "Resume conversation" : "Pause conversation"} onClick={() => { setPaused(!paused); if (emergencyNotice && paused) setEmergencyNotice(false); }}>{paused ? <Play /> : <Pause />}{paused ? "Resume" : "Pause"}</button><button className="button ghost small" onClick={() => { clearChatMemory(null); setToast("Conversation history cleared."); }}><Trash2 /> Clear</button><button className="button ghost small" onClick={() => clearChatMemory(module)}><MoreHorizontal /> Restart</button></div></div>
                {emergencyNotice && <div className="emergency-bar" role="alert"><ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} /><div><strong>Urgent support pause:</strong> Prompts are paused. Please contact local emergency services (e.g. <strong>112</strong>) or Childline (<strong>1098</strong>) / Tele-MANAS (<strong>14416</strong>) if someone needs immediate help.</div></div>}
                {chatError && <div className="chat-error-bar" role="alert"><span><strong>AI response unavailable:</strong> {chatError}</span><div style={{ display: "flex", gap: 7 }}><button className="button small" disabled={typing || !pendingTurn} onClick={() => { if (pendingTurn) void submitTurn(pendingTurn, "auto", false); }}><RefreshCw size={13} /> Retry Live AI</button><button className="button small secondary" disabled={typing || !pendingTurn} onClick={() => { setModePreference("demo"); if (pendingTurn) void submitTurn(pendingTurn, "demo", false); }}>Use Demo Mode</button></div></div>}
                <div className="chat-feed" ref={feedRef} aria-live="polite">
                  {messages.map((message, index) => <div key={`${index}-${message.time}`} className={`message-row ${message.role === "user" ? "user" : ""}`}><div className="message-avatar">{message.role === "user" ? "Y" : <Sparkles />}</div><div><div className="bubble">{message.tag && <span className="followup-tag">{message.tag}</span>}{message.tag ? <div>{message.content}</div> : message.content}</div><div className="message-time">{message.time}</div>{message.role === "assistant" && message.prompt && message.prompt.id === activePrompt?.id && !askingQuestion && !activeFollowUp && message.prompt.kind === "choice" && <div className="choice-list" aria-label="Choose one response">{message.prompt.options?.map((option) => <button className="choice-button" key={option} disabled={paused || typing} onClick={() => void advanceConversation(option)}>{option}<ArrowRight size={13} /></button>)}</div>}</div></div>)}
                  {typing && <div className="message-row"><div className="message-avatar"><Sparkles /></div><div className="typing" aria-label="Assistant is responding"><i /><i /><i /></div></div>}
                  {!module && !typing && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingLeft: 36 }}><button className="button small secondary" onClick={() => beginFlow("autism")}>Communication & social development</button><button className="button small secondary" onClick={() => beginFlow("dyslexia")}>Reading & learning</button></div>}
                </div>
                {activePrompt && <div className="response-hint">{askingQuestion ? "Ask a general educational question. The assistant cannot assess or diagnose." : activeFollowUp ? "Adaptive follow-up · answer briefly in your own words, or skip to move to the next topic." : activePrompt.kind === "choice" ? "Choose one option above. You can also skip this prompt." : activePrompt.kind === "short" ? "Short answer · a word or a few words is enough." : "Open response · share a few sentences, only what feels comfortable."}</div>}
                <div className="chat-compose">
                  {askingQuestion ? <textarea className="input" aria-label="Ask a general question" placeholder="Ask a general question about this topic…" rows={2} maxLength={800} value={input} disabled={!module || paused || typing} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} /> : activePrompt?.kind === "short" && !activeFollowUp ? <input className="input" aria-label="Your short response" placeholder="A few words…" maxLength={100} value={input} disabled={!module || paused || typing} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); sendMessage(); } }} /> : <textarea className="input" aria-label="Your response" placeholder={paused ? "Resume when you're ready" : activeFollowUp ? "Reply to the follow-up question…" : activePrompt?.kind === "choice" ? "Choose an option above, or skip…" : "Share a few sentences, only what feels comfortable…"} rows={2} maxLength={1200} value={input} disabled={!module || paused || typing || (activePrompt?.kind === "choice" && !activeFollowUp)} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && activePrompt?.kind !== "paragraph" && !activeFollowUp) { event.preventDefault(); sendMessage(); } }} />}
                  <button className="button" onClick={sendMessage} disabled={!module || paused || typing || !input.trim()} aria-label={askingQuestion ? "Ask question" : "Send response"}>{askingQuestion ? <Sparkles /> : <Send />}</button>
                </div>
                <div className="chat-footnote">{paused ? "Conversation paused. Temporary session memory stays on this page until cleared." : "You can skip a question, pause, clear history, or leave at any time. Please don't include identifying details."}{module && <><button className="text-button" style={{ float: "right", fontSize: 9 }} onClick={() => setAskingQuestion(!askingQuestion)} disabled={paused || typing}>{askingQuestion ? "Back to prompt" : "Ask a general question"}</button>{!askingQuestion && <button className="text-button" style={{ float: "right", fontSize: 9, marginRight: 12 }} onClick={() => void advanceConversation("", true)} disabled={paused || typing}>{activeFollowUp ? "Skip to next topic" : "Skip this question"}</button>}</>}</div>
              </div></section>}
            {view === "summary" && <Summary module={module} responses={responses} observations={observations} onDownload={() => void downloadReport()} onDirectory={() => goTo("directory")} onRestart={() => beginWithConsent(module || "autism")} />}
            {view === "directory" && <section><div className="view-header"><div><span className="demo-chip">FICTIONAL DEMO PROFILES</span><h1 style={{ marginTop: 9 }}>Find a professional</h1><p>Sample listings only. No real credentials or availability are verified.</p></div></div><div className="filter-row"><label style={{ position: "relative", flex: "1 1 190px" }}><Search size={15} style={{ position: "absolute", top: 11, left: 12, color: "#9aa7b6" }} /><input className="input" style={{ paddingLeft: 35 }} placeholder="Search name or specialty" value={filter} onChange={(event) => setFilter(event.target.value)} /></label><select className="select" value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)}><option>All languages</option><option>English</option><option>Hindi</option><option>Kannada</option><option>Gujarati</option><option>Tamil</option></select><select className="select" value={feeFilter} onChange={(event) => setFeeFilter(event.target.value)}><option>Any fee</option><option>Under ₹1,000</option><option>₹1,000 and above</option></select></div><div className="professional-grid">{visibleProfessionals.map((person) => <ProfessionalCard key={person.id} person={person} onBook={() => openBooking(person)} />)}</div>{visibleProfessionals.length === 0 && <div className="empty-state">No demo profiles match those filters.</div>}</section>}
            {view === "booking" && <section><div className="view-header"><div><span className="demo-chip">SIMULATED BOOKING</span><h1 style={{ marginTop: 9 }}>Book a conversation</h1><p>Timezone: Asia/Kolkata (IST). Demo slots and profiles are fictional.</p></div><button className="button ghost small" onClick={() => goTo("directory")}><ArrowLeft /> Back to professionals</button></div><div className="booking-steps">{["Choose a time", "Review details", "Demo checkout"].map((label, index) => <span className={`step-pill ${bookingStep === index + 1 ? "active" : ""}`} key={label}>{index + 1}. {label}</span>)}</div><div className="booking-layout"><div className="panel-card">
              {bookingStep === 1 && <><div className="doctor-top"><div className={`doctor-avatar ${selectedProfessional.color}`}>{selectedProfessional.initials}</div><div><h3>{selectedProfessional.name}</h3><p>{selectedProfessional.specialty} · fictional demo profile</p></div></div><div className="form-grid" style={{ marginTop: 20 }}><div className="form-field"><label htmlFor="booking-date">Choose a date</label><input id="booking-date" className="input" type="date" min={indiaDate(new Date())} value={appointmentDate} onChange={(event) => { setAppointmentDate(event.target.value); setSelectedSlot(""); }} /></div><div className="form-field"><label htmlFor="consult-type">Consultation type</label><select id="consult-type" className="input" value={consultType} onChange={(event) => setConsultType(event.target.value)}><option>Video consultation</option><option>Audio consultation</option><option>Messaging session</option></select></div></div><div className="form-field" style={{ marginTop: 19 }}><label>Available demo times · India Standard Time</label><div className="slots">{["10:00 AM", "11:30 AM", "2:00 PM", "4:30 PM"].map((slot) => <button className={`slot ${selectedSlot === slot ? "active" : ""}`} key={slot} onClick={() => setSelectedSlot(slot)}>{slot}</button>)}</div></div><button className="button" onClick={() => !appointmentDate ? setToast("Please choose a date first.") : selectedSlot ? setBookingStep(2) : setToast("Please select an available demo time.")}>Continue to review <ArrowRight /></button></>}
              {bookingStep === 2 && <><h2 style={{ marginTop: 0 }}>Review your demo booking</h2><p style={{ color: "#728198", fontSize: 12, lineHeight: 1.7 }}>This fictional consultation is for demonstration only. No real provider will join.</p><div style={{ padding: 16, background: "#f6f9fc", borderRadius: 13, fontSize: 12, lineHeight: 2 }}><strong>{selectedProfessional.name}</strong><br />{new Date(`${appointmentDate}T12:00:00`).toLocaleDateString("en-IN", { dateStyle: "full" })} · {selectedSlot} IST<br />{consultType}<br /><strong>₹{selectedProfessional.fee.toLocaleString("en-IN")} (demo amount only)</strong></div><div style={{ display: "flex", gap: 9, marginTop: 18 }}><button className="button ghost" onClick={() => setBookingStep(1)}><ArrowLeft /> Edit</button><button className="button" onClick={() => void reserveSlot()} disabled={bookingBusy}>{bookingBusy ? "Reserving…" : "Continue to demo checkout"} <ArrowRight /></button></div></>}
              {bookingStep === 3 && <><div className="icon-box" style={{ width: 48, height: 48, color: "#24886e", background: "#e7f8f2" }}><CheckCircle2 /></div><h2>Demo slot reserved</h2><p style={{ color: "#728198", fontSize: 12, lineHeight: 1.7 }}>A demo reservation has been created. Continue to the simulated checkout; no payment details are requested or collected.</p><button className="button" onClick={completeDemoPayment}>Confirm demo booking — no charge <ArrowRight /></button></>}
            </div><aside className="panel-card booking-summary"><div className="panel-title"><h3>Booking summary</h3><CalendarDays size={17} color="#4484d2" /></div><p style={{ color: "#78899c", fontSize: 11, lineHeight: 1.8 }}>Demo profiles and time slots are fictional. Slot reservation is a temporary in-memory demo guard, not a production booking system.</p><div className="demo-banner">MOCK PAYMENT ONLY<br />No Razorpay order is created. No card information is collected.</div></aside></div></section>}
            {view === "consultation" && <section><div className="view-header"><div><span className="demo-chip">SIMULATION ONLY</span><h1 style={{ marginTop: 9 }}>Your consultation room</h1><p>Integrated demo chat and mock video controls.</p></div><button className="button ghost small" onClick={() => { setCallActive(false); setView("dashboard"); }}>Leave room <ArrowLeft /></button></div><div className="demo-banner" style={{ marginBottom: 14 }}>MOCK VIDEO CONSULTATION — SIMULATION ONLY. This is not a real clinician connection, and microphone/camera are not accessed.</div><div className="consult-grid"><div><div className="video-box"><span className="video-label"><span style={{ color: "#8ae2b0" }}>●</span> {callActive ? `Connected · ${String(Math.floor(callSeconds / 60)).padStart(2, "0")}:${String(callSeconds % 60).padStart(2, "0")}` : "Call ended"}</span><div style={{ textAlign: "center" }}><div className="video-avatar">{selectedProfessional.initials}</div><p style={{ fontSize: 12, margin: "13px 0 4px" }}>{selectedProfessional.name}</p><small style={{ color: "#b3c9df", fontSize: 9 }}>Demo professional · not verified</small></div><div className="self-preview">{cameraOn ? "Camera preview simulated" : "Self preview off"}</div></div><div className="call-controls"><button className={`control-button ${micOn ? "active" : ""}`} title={micOn ? "Mute" : "Unmute"} onClick={() => setMicOn(!micOn)}>{micOn ? <Mic /> : <MicOff />}</button><button className={`control-button ${cameraOn ? "active" : ""}`} title={cameraOn ? "Turn camera off" : "Turn camera on"} onClick={() => setCameraOn(!cameraOn)}><Video /></button><button className="control-button end" title="End simulated call" onClick={() => setCallActive(false)}><X /></button></div></div><div className="panel-card consult-chat"><div className="panel-title"><h3>In-room messages</h3><span className="demo-chip">DEMO CHAT</span></div><div className="consult-messages">{consultMessages.length ? consultMessages.map((message, index) => <div className={`consult-bubble ${message.own ? "user" : ""}`} key={`${message.text}-${index}`}>{message.text}</div>) : <div className="empty-state" style={{ padding: "28px 3px" }}>Messages you send here stay in this temporary demo room.</div>}</div><div style={{ display: "flex", gap: 7 }}><input className="input" aria-label="Write a message" placeholder="Write a message…" value={consultDraft} onChange={(event) => setConsultDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (consultDraft.trim()) { setConsultMessages([...consultMessages, { text: consultDraft.trim(), own: true }]); setConsultDraft(""); } } }} /><button className="button small" aria-label="Send message" onClick={() => { if (consultDraft.trim()) { setConsultMessages([...consultMessages, { text: consultDraft.trim(), own: true }]); setConsultDraft(""); } }}><Send /></button></div></div></div></section>}
            {view === "settings" && <section><div className="view-header"><div><h1>Profile & settings</h1><p>Manage your local demonstration session.</p></div></div><div className="panel-card" style={{ maxWidth: 620 }}><div className="doctor-top"><div className="doctor-avatar">NS</div><div><h3>NeuroSpark demo caregiver</h3><p>Demo session · browser-only, not a verified account</p></div></div><h3 style={{ marginTop: 25 }}>Privacy & data</h3><p style={{ color: "#728198", fontSize: 11, lineHeight: 1.8 }}>This prototype does not connect to Supabase Auth or a persistent user database. Conversation content remains in page memory. Demo appointments are stored locally in this browser. Do not enter real names or sensitive health information.</p><button className="button ghost small" onClick={() => { localStorage.removeItem("neurospark-demo-appointments"); updateAppointments([]); setToast("Local demo appointments cleared."); }}>Clear demo appointment history</button></div></section>}
          </main>
        </motion.div>}
      </AnimatePresence>

      <AnimatePresence>{modal && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
        <motion.div className="modal" initial={{ opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: .98 }} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          {modal === "signin" ? <><div className="modal-head"><div><span className="eyebrow">WELCOME TO NEUROSPARK</span><h2 id="modal-title" style={{ marginTop: 8 }}>Start your demo space</h2><p>No password, account, or real personal details needed.</p></div><button className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={16} /></button></div><div className="demo-banner" style={{ margin: "20px 0" }}>DEMONSTRATION SIGN-IN ONLY. This does not create an account or protect personal data. Please use a fictional email.</div><form onSubmit={submitSignIn}><div className="form-field"><label htmlFor="demo-email">Email for this demo session</label><input id="demo-email" className="input" type="email" placeholder="you@example.test" required autoComplete="off" /></div><button className="button" style={{ width: "100%", marginTop: 15 }}>Continue to demo <ArrowRight /></button></form></> : <><div className="modal-head"><div><span className="eyebrow">A MOMENT FOR CONSENT</span><h2 id="modal-title" style={{ marginTop: 8 }}>Before we begin</h2><p>You&apos;re in control of what you choose to share.</p></div><button className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={16} /></button></div><div className="demo-banner" style={{ margin: "19px 0" }}>PROTOTYPE DEMONSTRATION ITEMS — NOT A VALIDATED INSTRUMENT. This experience cannot diagnose and is not medical advice.</div><ul style={{ paddingLeft: 18, color: "#728198", fontSize: 11, lineHeight: 1.85 }}><li>Please do not enter your child&apos;s name, date of birth, school, or other identifying information.</li><li>You may skip any prompt, pause, or stop at any point.</li><li>If discussing a minor, continue only as their parent or legal guardian.</li><li>Conversation text is not securely stored or transmitted outside this demo except to a server-side AI provider when configured.</li></ul><button className="button" style={{ width: "100%", marginTop: 11 }} onClick={() => { setModal(null); startFlow(pendingModule); }}>I understand and continue <ArrowRight /></button></>}
        </motion.div>
      </motion.div>}</AnimatePresence>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Dashboard({ appointments, onStart, onDirectory, onHistory, onAppointment, onNotify }: { appointments: Appointment[]; onStart: (kind: ModuleKey) => void; onDirectory: () => void; onHistory: () => void; onAppointment: () => void; onNotify: () => void }) {
  return <section><div className="view-header"><div><span className="eyebrow">YOUR NEUROSPARK SPACE</span><h1 style={{ marginTop: 7 }}>Welcome, caregiver</h1><p>A calm place to explore, reflect and choose your next step.</p></div><button className="button ghost small" onClick={onNotify}><Bell /> Notifications</button></div><div className="demo-banner" style={{ marginBottom: 15 }}>DEMONSTRATION DASHBOARD — Use fictional details only. NeuroSpark is not a medical service.</div><div className="dashboard-hero"><div><span className="eyebrow">A SMALL STEP IS STILL A STEP</span><h2>Where would you like to begin?</h2><p>Take a moment to reflect on what you’ve noticed. You can pause, skip, or come back whenever you like.</p><div className="dashboard-actions"><button className="button small" onClick={() => onStart("autism")}>Start a conversation <ArrowRight /></button><button className="button small secondary" onClick={onDirectory}>Explore professionals</button></div></div><div style={{ position: "relative", zIndex: 1, color: "#3e83d6" }}><Sparkles size={37} /></div></div><div className="quick-grid"><button className="quick-card" onClick={() => onStart("autism")}><IconBox><HeartHandshake /></IconBox><h3>Communication & development</h3><p>Reflect on social communication, routines, play and sensory experiences.</p></button><button className="quick-card" onClick={() => onStart("dyslexia")}><IconBox><BookOpen /></IconBox><h3>Reading & learning</h3><p>Explore reading, sounds, spelling and learning preferences.</p></button><button className="quick-card" onClick={onDirectory}><IconBox><HeartHandshake /></IconBox><h3>Find a professional</h3><p>View fictional demo profiles and sample availability.</p></button></div><div className="panel-card"><div className="panel-title"><h3>Upcoming demo appointments</h3><button onClick={onAppointment}>View appointment room</button></div>{appointments.length ? appointments.slice(0, 2).map((appointment) => <div key={appointment.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", borderTop: "1px solid #f0f3f7", fontSize: 11 }}><span><strong>{appointment.professional}</strong><br /><span style={{ color: "#8392a4" }}>{appointment.date} · {appointment.slot}</span></span><span className="demo-chip">{appointment.status}</span></div>) : <div className="empty-state"><IconBox><CalendarDays /></IconBox><strong>No appointments yet</strong><p>When you’re ready, explore a demo professional and see the booking flow.</p><button className="button small secondary" onClick={onDirectory}>Explore directory</button></div>}</div><div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 16 }}><button className="button ghost small" onClick={onHistory}><FileText /> Conversation summary</button><span style={{ color: "#9aa6b5", fontSize: 9, alignSelf: "center" }}>Your demo activity is not a clinical record.</span></div></section>;
}

function ProfessionalCard({ person, onBook }: { person: Professional; onBook: () => void }) {
  return <article className="professional-card"><div className="doctor-top"><div className={`doctor-avatar ${person.color}`}>{person.initials}</div><div><h3>{person.name}</h3><p>{person.specialty}</p></div></div><div style={{ marginTop: 12 }}><span className="demo-chip">DEMO · NOT VERIFIED</span></div><div className="doctor-info">{person.qualifications}<br />{person.experience} · {person.languages.join(", ")}<br /><Clock3 size={12} style={{ verticalAlign: "middle" }} /> {person.availability}<p style={{ marginBottom: 0 }}>{person.about}</p></div><div className="doctor-bottom"><div><strong>₹{person.fee.toLocaleString("en-IN")}</strong><small> demo fee</small></div><button className="button small" onClick={onBook}>Book demo <ArrowRight /></button></div></article>;
}

function Summary({ module, responses, observations, onDownload, onDirectory, onRestart }: { module: ModuleKey | null; responses: string[]; observations: ObservationItem[]; onDownload: () => void; onDirectory: () => void; onRestart: () => void }) {
  const activeModule = module ?? "autism";
  const prompts = conversationPrompts[activeModule];
  const answered = responses.filter((response) => response.trim() && response !== "Skipped by caregiver").length;
  const skipped = responses.filter((response) => response === "Skipped by caregiver").length;
  const notReached = Math.max(0, prompts.length - responses.length);
  const formatCounts = prompts.reduce<Record<string, number>>((counts, prompt, index) => {
    if (responses[index]?.trim() && responses[index] !== "Skipped by caregiver") counts[prompt.kind] = (counts[prompt.kind] ?? 0) + 1;
    return counts;
  }, {});
  const formatRows = [
    { label: "Multiple-choice", value: formatCounts.choice ?? 0, color: "#5b91e8" },
    { label: "Short answers", value: formatCounts.short ?? 0, color: "#53b9c9" },
    { label: "Paragraph answers", value: formatCounts.paragraph ?? 0, color: "#857fe0" },
  ];
  const maxFormatCount = Math.max(1, ...formatRows.map((row) => row.value));
  return <section><div className="view-header"><div><span className="eyebrow">A MOMENT TO REFLECT</span><h1 style={{ marginTop: 7 }}>Your conversation summary</h1><p>A descriptive recap and simple counts from this demonstration.</p></div><span className="demo-chip">{module === "dyslexia" ? "READING & LEARNING" : "COMMUNICATION & DEVELOPMENT"}</span></div><div className="demo-banner" style={{ marginBottom: 14 }}>DEMO OUTPUT — NOT A VALIDATED SCREENING RESULT<br />This tool does not diagnose. Please consult a qualified professional (paediatrician, psychologist, or special educator).</div>
    <article className="summary-card"><span className="eyebrow">NEUROSPARK · {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}</span><h2>What you chose to share</h2><p>This report organizes only the caregiver’s responses. Counts describe completion of demo prompts; they are not scores, symptom counts, or clinical interpretation.</p>
      <h3>Conversation overview</h3><div className="analysis-metrics"><div><strong>{answered}</strong><span>answered</span></div><div><strong>{skipped}</strong><span>skipped</span></div><div><strong>{notReached}</strong><span>not reached</span></div></div>
      <h3>Response formats · descriptive counts</h3><div className="response-chart" role="img" aria-label={`Response counts: ${formatRows.map((row) => `${row.label} ${row.value}`).join(", ")}`}><p>How answered prompts were formatted in this conversation:</p>{formatRows.map((row) => <div className="response-chart-row" key={row.label}><span>{row.label}</span><div className="chart-track"><i style={{ width: `${row.value ? Math.max(8, (row.value / maxFormatCount) * 100) : 0}%`, background: row.color }} /></div><strong>{row.value}</strong></div>)}</div>
      <h3>Observations by topic</h3><ol className="summary-observations">{prompts.map((prompt, index) => <li key={prompt.id}><strong>{prompt.topic}</strong><span className="summary-format">{prompt.kind === "choice" ? "Multiple-choice" : prompt.kind === "short" ? "Short answer" : "Paragraph answer"}</span><p>{responses[index] && responses[index] !== "Skipped by caregiver" ? responses[index] : <em>{responses[index] === "Skipped by caregiver" ? "Skipped by caregiver." : "Not answered in this conversation."}</em>}</p></li>)}</ol>
      {observations.length > 0 && <><h3>Categorized observations (caregiver-reported)</h3><div className="obs-chip-list">{observations.map((obs, idx) => <span className="obs-chip" key={`${obs.category}-${idx}`}><strong>{obs.category.replace("_", " ")}:</strong>{obs.description}</span>)}</div></>}
      <h3>How to read this analysis</h3><p>The charts show only the number and format of prompts completed in this demo. They do not measure developmental traits, compare a child with other children, identify patterns, or estimate likelihood of any condition.</p><h3>Possible next step</h3><p>If you would like guidance, consider discussing your questions with a qualified paediatrician, psychologist, or special educator. This summary is not a substitute for professional advice.</p><div className="demo-banner" style={{ marginTop: 19 }}>DEMO OUTPUT — NOT A VALIDATED SCREENING RESULT. No risk score, percentage, diagnosis, or unsupported interpretation is provided.</div><div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 20 }}><button className="button small" onClick={onDownload}><Download /> Download detailed PDF report</button><button className="button small secondary" onClick={onDirectory}>Explore demo professionals <ArrowRight /></button><button className="button small ghost" onClick={onRestart}>Start a new conversation</button></div>
    </article></section>;
}