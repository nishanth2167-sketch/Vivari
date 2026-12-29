import { useState } from "react";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Label = "confirmed" | "unclear" | "missing";
type Point = { label: Label; text: string; quote: string | null; downgraded?: boolean };
type Question = { q: string; priority: string };
type Result = { points: Point[]; deliverables: string[]; questions: Question[]; vague_words: string[] };

const TITLES: Record<Label, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };

function buildBrief(r: Result): string {
  const sec = (l: Label) =>
    r.points
      .filter((p) => p.label === l)
      .map((p) => `- ${p.text}${p.quote ? ` ("${p.quote}")` : ""}`)
      .join("\n") || "- none";
  return [
    "CONFIRMED\n" + sec("confirmed"),
    "UNCLEAR\n" + sec("unclear"),
    "MISSING\n" + sec("missing"),
    "DELIVERABLES\n" + (r.deliverables.map((d) => `[ ] ${d}`).join("\n") || "- none"),
    "QUESTIONS FOR THE CLIENT\n" + (r.questions.map((x, i) => `${i + 1}. (${x.priority}) ${x.q}`).join("\n") || "- none"),
  ].join("\n\n");
}

// Marks vague words inside the client's original text.
function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${esc.join("|")})`, "gi"));
  return (
    <>
      {parts.map((s, i) =>
        words.some((w) => w.toLowerCase() === s.toLowerCase()) ? <mark key={i}>{s}</mark> : s
      )}
    </>
  );
}

export default function App() {
  const [text, setText] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch(`${API}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.detail ?? "Something went wrong");
      setRes(data);
      setBrief(buildBrief(data));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(brief);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main>
      <h1>Vivari</h1>
      <p className="sub">Paste a vague client request. Get a draft brief and the questions to ask.</p>

      <textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Hi, I need a modern website for my shop, simple and ASAP."
      />
      <button onClick={run} disabled={busy || text.trim().length < 5}>
        {busy ? "Reading..." : "Make the brief"}
      </button>
      {err && <p className="err">{err}</p>}

      {res && (
        <>
          <div className="cols">
            {(["confirmed", "unclear", "missing"] as Label[]).map((l) => (
              <section key={l} className={l}>
                <h2>{TITLES[l]}</h2>
                {res.points.filter((p) => p.label === l).map((p, i) => (
                  <div className="pt" key={i}>
                    <b>{p.text}</b>
                    {p.quote && <blockquote>“{p.quote}”</blockquote>}
                    {p.downgraded && <small>Moved here: no matching quote found.</small>}
                  </div>
                ))}
              </section>
            ))}
          </div>

          <h2>Client's request, vague words marked</h2>
          <p className="orig"><Highlighted text={text} words={res.vague_words} /></p>

          <h2>Draft brief (you can edit it)</h2>
          <textarea rows={18} value={brief} onChange={(e) => setBrief(e.target.value)} />
          <button onClick={copy}>{copied ? "Copied" : "Copy brief"}</button>
        </>
      )}
    </main>
  );
}
