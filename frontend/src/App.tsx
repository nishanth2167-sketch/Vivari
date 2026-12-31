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

// The API test page wraps requests as {"text": "..."}; keep only the words inside.
function unwrap(s: string): string {
  try {
    const t = JSON.parse(s)?.text;
    if (typeof t === "string") return t;
  } catch {
    // not JSON: a normal request
  }
  return s;
}

const withAnswers = (original: string, answers: string[]) =>
  answers.length
    ? `${original}\n\nAdditional details from the client:\n${answers.map((a) => `- ${a}`).join("\n")}`
    : original;

// Questions arrive sorted, one per unclear or missing point.
const nextQuestion = (r: Result) => r.questions[0]?.q ?? "No open questions left.";

function counts(before: Result, after: Result): string {
  return (["confirmed", "unclear", "missing"] as Label[])
    .map((l) => {
      const n = (r: Result) => r.points.filter((p) => p.label === l).length;
      return `${TITLES[l]} ${n(before)} to ${n(after)}`;
    })
    .join(", ");
}

async function analyze(text: string): Promise<Result> {
  if (text.length > 4000) throw new Error("That is too long. The limit is 4000 characters.");
  const r = await fetch(`${API}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong");
  return data;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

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
  const [original, setOriginal] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [chat, setChat] = useState<{ from: "bot" | "you"; text: string }[]>([]);
  const [reply, setReply] = useState("");
  const [chatErr, setChatErr] = useState("");

  async function run() {
    setBusy(true);
    setErr("");
    try {
      const request = unwrap(text);
      const data = await analyze(request);
      setOriginal(request);
      setAnswers([]);
      setReply("");
      setChatErr("");
      setChat([{ from: "bot", text: nextQuestion(data) }]);
      setRes(data);
      setBrief(buildBrief(data));
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const answer = reply.trim();
    if (!res || busy || !answer) return;
    if (brief !== buildBrief(res) && !window.confirm("Updating replaces your edits to the draft brief. Continue?"))
      return;
    setBusy(true);
    setChatErr("");
    try {
      const all = [...answers, answer];
      const data = await analyze(withAnswers(original, all));
      setAnswers(all);
      setChat([...chat, { from: "you", text: answer }, { from: "bot", text: `${counts(res, data)}\n${nextQuestion(data)}` }]);
      setReply("");
      setRes(data);
      setBrief(buildBrief(data));
    } catch (e) {
      setChatErr(message(e));
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    setRes(null);
    setBrief("");
    setOriginal("");
    setAnswers([]);
    setChat([]);
    setReply("");
    setErr("");
    setChatErr("");
  }

  async function copy() {
    await navigator.clipboard.writeText(brief);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main className={res ? "wide" : ""}>
      <h1>Vivari</h1>
      <p className="sub">Paste a vague client request. Get a draft brief and the questions to ask.</p>

      <textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Hi, I need a modern website for my shop, simple and ASAP."
      />
      <button onClick={run} disabled={busy || unwrap(text).trim().length < 5}>
        {busy ? "Reading..." : "Make the brief"}
      </button>
      {err && <p className="err">{err}</p>}

      {res && (
        <div className="layout">
        <div>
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
          <p className="orig"><Highlighted text={withAnswers(original, answers)} words={res.vague_words} /></p>

          <h2>Draft brief (you can edit it)</h2>
          <textarea rows={18} value={brief} onChange={(e) => setBrief(e.target.value)} />
          <button onClick={copy}>{copied ? "Copied" : "Copy brief"}</button>
        </div>

        <aside>
          <h2>Add missing details</h2>
          <div className="log" aria-live="polite" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
            {chat.map((m, i) => (
              <p className={m.from} key={i}>{m.text}</p>
            ))}
            {busy && <p className="bot">Updating...</p>}
          </div>
          {chatErr && <p className="err">{chatErr}</p>}
          <form onSubmit={send}>
            <input value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Your answer" placeholder="Type your answer" />
            <button disabled={busy || !reply.trim()}>Send</button>
          </form>
          <button type="button" onClick={startOver} disabled={busy}>Start over</button>
        </aside>
        </div>
      )}
    </main>
  );
}
