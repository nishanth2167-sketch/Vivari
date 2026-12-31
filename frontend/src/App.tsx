
import { useState } from "react";
import "./style.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Point = {
  text: string;
  source?: string;
  reason?: string;
};

type Question = {
  question: string;
  reason?: string;
};

type Result = {
  confirmed: Point[];
  unclear: Point[];
  missing: Point[];
  deliverables: string[];
  questions: Question[];
  original_text?: string;
  brief?: string;
};

type Tab = "brief" | "deliverables" | "questions";

function App() {
  const [request, setRequest] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("brief");
  const [documentText, setDocumentText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function analyzeRequest() {
    if (!request.trim()) return;

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`${API}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: request }),
      });

      if (!response.ok) {
        throw new Error("Analysis failed. Please try again.");
      }

      const data = await response.json();
      setResult(data);

      const brief = [
        "PROJECT BRIEF",
        "",
        data.brief || "",
      ].join("\n");

      setDocumentText(brief);
      setActiveTab("brief");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setRequest("");
    setResult(null);
    setDocumentText("");
    setError("");
    setActiveTab("brief");
  }

  function getDocument() {
    if (!result) return "";

    if (activeTab === "brief") {
      return documentText;
    }

    if (activeTab === "deliverables") {
      return (result.deliverables || [])
        .map((item, index) => `${index + 1}. ${item}`)
        .join("\n");
    }

    return (result.questions || [])
      .map((item, index) => {
        const question =
          typeof item === "string" ? item : item.question;
        return `${index + 1}. ${question}`;
      })
      .join("\n");
  }

  async function copyDocument() {
    try {
      await navigator.clipboard.writeText(getDocument());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Unable to copy. Please select and copy the text manually.");
    }
  }

  const total =
    (result?.confirmed?.length || 0) +
    (result?.unclear?.length || 0) +
    (result?.missing?.length || 0);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">V</div>
          <span>VIVARI</span>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label">WORKSPACE</div>

          <button className="nav-item active" onClick={reset}>
            <span className="nav-symbol">＋</span>
            New analysis
          </button>

          <button className="nav-item" disabled>
            <span className="nav-symbol">▤</span>
            Recent projects
          </button>

          <button className="nav-item" disabled>
            <span className="nav-symbol">▧</span>
            Saved briefs
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-divider" />
          <div className="workspace-user">
            <div className="user-avatar">P</div>
            <div>
              <div className="user-name">My workspace</div>
              <div className="user-subtitle">Personal account</div>
            </div>
          </div>
          <div className="version">VIVARI · VERSION 1.0</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> New analysis
          </div>
          <div className="topbar-right">
            <span className="status-dot" />
            <span>Workspace ready</span>
          </div>
        </header>

        <div className="workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">PROJECT WORKSPACE</div>
              <h1>New analysis</h1>
              <p>
                Turn a client request into a clear, structured project brief.
              </p>
            </div>

            <button className="secondary-button" onClick={reset}>
              New project
            </button>
          </div>

          <section className="input-panel">
            <div className="panel-heading">
              <div>
                <h2>Client request</h2>
                <p>Paste the original message from your client.</p>
              </div>
              <span className="field-label">INPUT</span>
            </div>

            <textarea
              className="request-input"
              placeholder="Paste the client's project description here..."
              value={request}
              onChange={(e) => setRequest(e.target.value)}
            />

            <div className="input-footer">
              <span className="character-count">
                {request.length} characters
              </span>

              <button
                className="primary-button"
                onClick={analyzeRequest}
                disabled={loading || !request.trim()}
              >
                {loading ? "Analysing..." : "Analyse request"}
                {!loading && <span>→</span>}
              </button>
            </div>

            {error && <div className="error-message">{error}</div>}
          </section>

          {loading && (
            <div className="loading-message">
              Analysing the client's request...
            </div>
          )}

          {result && (
            <div className="results-area">
              <div className="results-heading">
                <div>
                  <div className="eyebrow">ANALYSIS RESULTS</div>
                  <h2>Requirement overview</h2>
                </div>
                <span className="result-count">{total} findings</span>
              </div>

              <section className="overview-panel">
                <div className="overview-item">
                  <div className="overview-label">
                    <span className="small-dot confirmed-dot" />
                    Confirmed
                  </div>
                  <div className="overview-number">
                    {result.confirmed?.length || 0}
                  </div>
                  <div className="overview-description">
                    Explicitly stated requirements
                  </div>
                </div>

                <div className="overview-item">
                  <div className="overview-label">
                    <span className="small-dot unclear-dot" />
                    Unclear
                  </div>
                  <div className="overview-number">
                    {result.unclear?.length || 0}
                  </div>
                  <div className="overview-description">
                    Needs further clarification
                  </div>
                </div>

                <div className="overview-item">
                  <div className="overview-label">
                    <span className="small-dot missing-dot" />
                    Missing
                  </div>
                  <div className="overview-number">
                    {result.missing?.length || 0}
                  </div>
                  <div className="overview-description">
                    Decisions not yet provided
                  </div>
                </div>
              </section>

              <section className="findings-panel">
                <div className="section-heading">
                  <h2>Requirement review</h2>
                  <span>Based on original request</span>
                </div>

                {[
                  {
                    title: "Confirmed requirements",
                    items: result.confirmed || [],
                    className: "confirmed",
                  },
                  {
                    title: "Unclear requirements",
                    items: result.unclear || [],
                    className: "unclear",
                  },
                  {
                    title: "Missing information",
                    items: result.missing || [],
                    className: "missing",
                  },
                ].map((group) => (
                  <div className="finding-group" key={group.title}>
                    <div className="finding-title">
                      <span className={`small-dot ${group.className}-dot`} />
                      {group.title}
                      <span className="finding-count">
                        {group.items.length}
                      </span>
                    </div>

                    {group.items.length === 0 ? (
                      <div className="empty-finding">
                        No findings in this category.
                      </div>
                    ) : (
                      group.items.map((item, index) => (
                        <div className="finding-row" key={index}>
                          <div className="finding-text">{item.text}</div>
                          {item.source && (
                            <div className="finding-source">
                              Source: “{item.source}”
                            </div>
                          )}
                          {item.reason && (
                            <div className="finding-reason">
                              {item.reason}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </section>

              <section className="document-panel">
                <div className="document-header">
                  <div>
                    <div className="eyebrow">PROJECT DOCUMENTATION</div>
                    <h2>Generated documents</h2>
                  </div>

                  <button className="secondary-button" onClick={copyDocument}>
                    {copied ? "Copied" : "Copy content"}
                  </button>
                </div>

                <div className="document-tabs">
                  <button
                    className={activeTab === "brief" ? "selected" : ""}
                    onClick={() => setActiveTab("brief")}
                  >
                    Project brief
                  </button>
                  <button
                    className={activeTab === "deliverables" ? "selected" : ""}
                    onClick={() => setActiveTab("deliverables")}
                  >
                    Deliverables
                  </button>
                  <button
                    className={activeTab === "questions" ? "selected" : ""}
                    onClick={() => setActiveTab("questions")}
                  >
                    Client questions
                  </button>
                </div>

                {activeTab === "brief" ? (
                  <textarea
                    className="document-editor"
                    value={documentText}
                    onChange={(e) => setDocumentText(e.target.value)}
                  />
                ) : (
                  <div className="document-list">
                    {activeTab === "deliverables" &&
                      (result.deliverables || []).map((item, index) => (
                        <div className="document-list-item" key={index}>
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          {item}
                        </div>
                      ))}

                    {activeTab === "questions" &&
                      (result.questions || []).map((item, index) => (
                        <div className="document-list-item" key={index}>
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          {typeof item === "string" ? item : item.question}
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
