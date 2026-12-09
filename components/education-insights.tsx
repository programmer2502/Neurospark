import { BookOpenCheck, HeartHandshake, Info, Sparkles } from "lucide-react";
import { educationChartData, educationalGuides } from "@/lib/demo-content";

export default function EducationInsights() {
  const researchLabUrl = process.env.NEXT_PUBLIC_RESEARCH_LAB_URL;
  const groups = [
    { key: "autism", title: "Communication & development", entries: educationChartData.filter((entry) => entry.module === "Communication & development") },
    { key: "dyslexia", title: "Reading & learning", entries: educationChartData.filter((entry) => entry.module === "Reading & learning") },
  ];

  return (
    <section className="section education-section" id="learn">
      <div className="section-heading">
        <span className="eyebrow">A PLACE TO LEARN</span>
        <h2>Clear information, without labels.</h2>
        <p>Explore a few general starting points, then bring individual questions to a qualified professional. Everyone’s experience is different.</p>
      </div>
      <div className="education-grid">
        {(["autism", "dyslexia"] as const).map((key) => {
          const guide = educationalGuides[key];
          return (
            <article className="education-card" key={key}>
              <div className="education-card-title"><span className={`education-icon ${key}`} aria-hidden="true">{key === "autism" ? <HeartHandshake /> : <BookOpenCheck />}</span><div><span className="demo-chip">GENERAL INFORMATION</span><h3>{guide.title}</h3></div></div>
              <ul>{guide.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
              <a className="source-link" href={guide.url} target="_blank" rel="noreferrer">Source: {guide.source} <span aria-hidden="true">↗</span></a>
            </article>
          );
        })}
      </div>
      <div className="chart-card">
        <div className="chart-intro"><span className="education-icon chart-icon" aria-hidden="true"><Sparkles /></span><div><span className="eyebrow">ILLUSTRATIVE TOPIC MAP</span><h3>What the demo conversations cover</h3><p>This chart counts example prompts by broad topic. It does not show symptom frequency, prevalence, scores, or an assessment result.</p></div></div>
        <div className="chart-groups">
          {groups.map((group) => (
            <div className="chart-group" key={group.key}>
              <h4>{group.title}</h4>
              {group.entries.map((entry) => (
                <div className="chart-row" key={entry.label}>
                  <span>{entry.label}</span>
                  <div className="chart-track" aria-hidden="true"><i style={{ width: `${entry.prompts * 50}%`, background: entry.color }} /></div>
                  <strong>{entry.prompts} {entry.prompts === 1 ? "prompt" : "prompts"}</strong>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="chart-note"><Info size={14} /> Counts describe the wording of this prototype only—not people, symptoms, outcomes, or clinical evidence.</p>
      </div>
      <div className="education-disclaimer">Educational information is a brief introduction, not medical or educational advice. NeuroSpark’s conversation items are not a validated instrument and cannot diagnose.</div>
      {researchLabUrl && <div className="education-disclaimer" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}><span><strong>Experimental research workbench</strong><br />Separate, optional Streamlit companion for permitted, de-identified labeled datasets. It is not a screening or diagnostic feature.</span><a className="button small secondary" href={researchLabUrl} target="_blank" rel="noreferrer">Open research workbench ↗</a></div>}
    </section>
  );
}
