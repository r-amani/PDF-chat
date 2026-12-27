import { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import "./App.css";

const API = "http://localhost:5000";

function App() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  async function handleUpload() {
    setBusy(true);
    setStatus("Reading and indexing your PDF...");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API}/upload`, { method: "POST", body: form });
      const data = await res.json();
      setStatus(
        data.error || `Ready: ${data.pages} pages, ${data.chunks} chunks`,
      );
    } catch (err) {
      setStatus(err.message);
    }
    setBusy(false);
  }

  async function handleAsk(e) {
    e.preventDefault();
    const q = question.trim();
    if (!q || !file || busy) return;

    setQuestion("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text: q }]);

    let reply;
    try {
      const res = await fetch(`${API}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, docName: file.name }),
      });
      const data = await res.json();
      reply = data.error
        ? data.error.includes("429")
          ? "The daily or per-minute limit is used up. Please try again later."
          : data.error
        : data.answer;
    } catch (err) {
      reply = err.message;
    }

    setMessages((m) => [...m, { role: "bot", text: reply }]);
    setBusy(false);
  }

  function handleFile(e) {
    setFile(e.target.files[0] || null);
    setStatus("");
    setMessages([]);
  }

  return (
    <main className="app">
      <header>
        <h1>Chat with your PDF</h1>
        <p>Upload a document and ask it anything.</p>
      </header>

      <section className="upload">
        <label className="picker">
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFile}
            disabled={busy}
          />
          {file ? file.name : "Choose a PDF"}
        </label>
        <button onClick={handleUpload} disabled={!file || busy}>
          Upload
        </button>
      </section>
      {status && <p className="status">{status}</p>}

      <section className="chat">
        {messages.length === 0 && (
          <p className="empty">Your conversation will appear here.</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <Markdown>{m.text}</Markdown>
          </div>
        ))}
        {busy && messages.at(-1)?.role === "user" && (
          <div className="bubble bot">Thinking...</div>
        )}
        <div ref={bottomRef} />
      </section>

      <form className="ask" onSubmit={handleAsk}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={file ? "Ask about your PDF..." : "Choose a PDF first"}
        />
        <button type="submit" disabled={!file || busy || !question.trim()}>
          Ask
        </button>
      </form>
    </main>
  );
}

export default App;
