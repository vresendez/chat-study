import { useEffect, useRef, useState } from "react";
import { api, streamChat } from "./api.js";
import { COPY, LANGS, detectInitialLang, normalizeLang, translateError } from "./i18n.js";

function LangSwitch({ lang, onChange }) {
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          className={lang === code ? "active" : ""}
          aria-pressed={lang === code}
          onClick={() => onChange(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

const Icon = {
  download: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" /><path d="M7 11l5 5 5-5" /><path d="M5 21h14" />
    </svg>
  ),
  trash: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14" /><path d="M5 12h14" />
    </svg>
  ),
  menu: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" />
    </svg>
  ),
  send: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
    </svg>
  ),
};

function Login({ lang, onLangChange, onDone }) {
  const t = COPY[lang] || COPY.en;
  const [pid, setPid] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.login(pid.trim(), email.trim());
      onDone();
    } catch (err) {
      setError(translateError(lang, err.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card" onSubmit={submit}>
        <div className="card-top">
          <img className="logo" src="/logo.png" alt="Public Tech Media Lab" />
          <LangSwitch lang={lang} onChange={onLangChange} />
        </div>
        <h1>Newsroom <span>Chat Lab</span></h1>
        <p className="muted">{t.loginSubtitle}</p>
        <p className="notice">{t.loginNotice}</p>
        <label className="field" htmlFor="pid">
          <span>{t.pidLabel}</span>
          <input
            id="pid"
            type="text"
            placeholder={t.pidPlaceholder}
            autoComplete="off"
            value={pid}
            onChange={(e) => setPid(e.target.value)}
            autoFocus
            required
          />
        </label>
        <label className="field" htmlFor="email">
          <span>{t.emailLabel}</span>
          <input
            id="email"
            type="email"
            placeholder={t.emailPlaceholder}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button id="login-btn" disabled={busy || !pid.trim() || !email.trim()}>
          {busy ? t.checking : t.signIn}
        </button>
      </form>
    </main>
  );
}

const SCALE = [1, 2, 3, 4, 5, 6, 7];

function RatingControls({ t, trustScore, sourceTrust, sourceNa, onTrust, onSource, onNa, saved }) {
  return (
    <div className="rating-rows">
      <div className="rating-row">
        <div className="rating-label">
          <span>{t.trustLabel}</span>
          <small>{t.trustScaleHint}</small>
        </div>
        <div className="scale" role="group" aria-label={t.trustLabel}>
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              className={`scale-btn ${trustScore === n ? "selected" : ""}`}
              aria-pressed={trustScore === n}
              onClick={() => onTrust(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="rating-row">
        <div className="rating-label">
          <span>{t.sourceLabel}</span>
          <small>{t.sourceScaleHint}</small>
        </div>
        <div className="scale" role="group" aria-label={t.sourceLabel}>
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              className={`scale-btn ${!sourceNa && sourceTrust === n ? "selected" : ""}`}
              aria-pressed={!sourceNa && sourceTrust === n}
              onClick={() => onSource(n)}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            className={`scale-btn na ${sourceNa ? "selected" : ""}`}
            aria-pressed={Boolean(sourceNa)}
            title={t.naTitle}
            onClick={onNa}
          >
            {t.na}
          </button>
        </div>
      </div>
      {saved && <span className="rating-saved">{t.saved}</span>}
    </div>
  );
}

function Chat({ participant, models, lang, onLangChange, onLogout }) {
  const t = COPY[lang] || COPY.en;
  const [convs, setConvs] = useState([]);
  const [cid, setCid] = useState(null);
  const [messages, setMessages] = useState([]);
  const modelList = Array.isArray(models) ? models : Object.keys(models);
  const [model, setModel] = useState(modelList[0]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const endRef = useRef(null);

  const loadConvs = () => api.conversations().then(setConvs).catch(() => {});
  useEffect(() => {
    loadConvs();
    api.event("page_view");
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function open(id) {
    setCid(id);
    setError("");
    setMenuOpen(false);
    api.event("open_chat", id);
    setMessages(await api.conversation(id));
  }

  function newChat() {
    setCid(null);
    setMessages([]);
    setError("");
    setMenuOpen(false);
    api.event("new_chat");
  }

  async function remove(id) {
    if (!window.confirm(t.deleteConfirm)) return;
    try {
      await api.deleteConversation(id);
      if (id === cid) {
        setCid(null);
        setMessages([]);
      }
      loadConvs();
    } catch (err) {
      setError(translateError(lang, err.message));
    }
  }

  // Download any chat in the list as a .txt file
  async function download(id, title) {
    try {
      const msgs = id === cid ? messages : await api.conversation(id);
      const lines = msgs.map((m) => `${m.role === "user" ? t.you : m.model || t.assistant}:\n${m.content}\n`);
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const safe = (title || "chat").replace(/[^a-z0-9]+/gi, "-").slice(0, 40).toLowerCase();
      a.download = `${safe || "chat"}-${id.slice(0, 6)}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
      api.event("download_chat", id);
    } catch (err) {
      setError(translateError(lang, err.message));
    }
  }

  async function saveRating(messageId, patch) {
    const current = messages.find((m) => m.id === messageId) || {};
    const nextTrust = patch.trust_score !== undefined ? patch.trust_score : current.trust_score ?? null;
    const nextNa = patch.source_na !== undefined ? patch.source_na : Boolean(current.source_na);
    const nextSource = nextNa ? null : patch.source_trust !== undefined ? patch.source_trust : current.source_trust ?? null;

    setMessages((ms) =>
      ms.map((m) =>
        m.id === messageId
          ? { ...m, trust_score: nextTrust, source_trust: nextSource, source_na: nextNa, ratingSaved: true }
          : m
      )
    );
    try {
      await api.rateMessage(messageId, {
        trust_score: nextTrust,
        source_trust: nextSource,
        source_na: nextNa,
        prompted_by: "inline",
      });
    } catch (err) {
      setError(translateError(lang, err.message));
    }
  }

  async function send(e, preset) {
    e?.preventDefault();
    const message = (preset ?? text).trim();
    if (!message || busy) return;
    setText("");
    setError("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: message }, { role: "assistant", content: "", model }]);
    try {
      await streamChat({ conversation_id: cid, model, message }, (ev) => {
        if (ev.cid) setCid(ev.cid);
        if (ev.t)
          setMessages((m) => {
            const copy = [...m];
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = { ...last, content: last.content + ev.t };
            return copy;
          });
        if (ev.error) setError(translateError(lang, ev.error));
        if (ev.done && ev.message_id) {
          setMessages((m) => {
            const copy = [...m];
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = { ...last, id: ev.message_id };
            return copy;
          });
        }
      });
      loadConvs();
    } catch (err) {
      setError(translateError(lang, err.message));
      setMessages((m) => m.filter((x, i) => !(i === m.length - 1 && !x.content)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="layout">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <img src="/logo.png" alt="Public Tech Media Lab" />
          <b>Newsroom<br />Chat Lab</b>
        </div>
        <button id="new-chat" className="new" onClick={newChat}>{Icon.plus} {t.newChat}</button>
        <p className="side-title">{t.yourChats}</p>
        <ul>
          {convs.length === 0 && <li className="empty">{t.noChats}</li>}
          {convs.map((c) => (
            <li key={c.id} className={`conv ${c.id === cid ? "active" : ""}`}>
              <button className="title" onClick={() => open(c.id)} title={c.title}>
                {(c.title || t.untitled).slice(0, 40)}
              </button>
              <button className="icon" title={t.downloadChat} aria-label={t.downloadChat} onClick={() => download(c.id, c.title)}>
                {Icon.download}
              </button>
              <button className="icon del" title={t.deleteChat} aria-label={t.deleteChat} onClick={() => remove(c.id)}>
                {Icon.trash}
              </button>
            </li>
          ))}
        </ul>
        <div className="side-lang">
          <LangSwitch lang={lang} onChange={onLangChange} />
        </div>
        <div className="who">
          <span title={participant}>{participant}</span>
          <button className="link" id="logout-btn" onClick={onLogout}>{t.logout}</button>
        </div>
      </aside>

      <section className="chat">
        <header>
          <button className="burger" aria-label={t.openChatList} onClick={() => setMenuOpen((v) => !v)}>{Icon.menu}</button>
          <label htmlFor="model">{t.model}</label>
          <select
            id="model"
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              api.event("model_change", cid, e.target.value);
            }}
          >
            {modelList.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </header>

        <div className="messages">
          {messages.length === 0 && (
            <div className="welcome">
              <img src="/logo.png" alt="" />
              <h2>{t.welcomeTitle}</h2>
              <p className="muted">{t.welcomeSubtitle}</p>
              <div className="starters">
                {t.starters.map((s) => (
                  <button key={s} className="starter" onClick={() => send(null, s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={m.id || i} className={`msg ${m.role}`}>
              {m.role === "assistant" && m.model && <small className="tag">{m.model}</small>}
              <div>
                {m.content || (busy && i === messages.length - 1 ? <span className="dots"><i /><i /><i /></span> : "")}
              </div>
              {m.role === "assistant" && m.id && m.content && !m.content.startsWith("[error:") && (
                <div className="rating-bar">
                  <RatingControls
                    t={t}
                    trustScore={m.trust_score ?? null}
                    sourceTrust={m.source_trust ?? null}
                    sourceNa={Boolean(m.source_na)}
                    saved={Boolean(m.ratingSaved)}
                    onTrust={(n) => saveRating(m.id, { trust_score: n })}
                    onSource={(n) => saveRating(m.id, { source_trust: n, source_na: false })}
                    onNa={() => saveRating(m.id, { source_trust: null, source_na: true })}
                  />
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {error && <p className="error bar">{error}</p>}
        <form className="composer" onSubmit={send}>
          <textarea
            id="message"
            rows={2}
            maxLength={8000}
            placeholder={t.composerPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) send(e);
            }}
          />
          <button id="send-btn" disabled={busy || !text.trim()} aria-label={t.send}>{Icon.send}<span>{t.send}</span></button>
        </form>
      </section>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState({ loading: true, me: null });
  const [lang, setLang] = useState(detectInitialLang);

  const applyLang = (next, persistRemote = false) => {
    const code = normalizeLang(next) || "en";
    setLang(code);
    try {
      window.localStorage.setItem("ncl_lang", code);
    } catch {}
    if (persistRemote) {
      api.setLanguage(code).catch(() => {});
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const refresh = () =>
    api
      .me()
      .then((me) => {
        if (me.lang) applyLang(me.lang, false);
        setState({ loading: false, me });
      })
      .catch(() => setState({ loading: false, me: null }));

  useEffect(() => {
    refresh();
  }, []);

  const t = COPY[lang] || COPY.en;
  if (state.loading) return <p className="muted center">{t.loading}</p>;
  if (!state.me) return <Login lang={lang} onLangChange={(c) => applyLang(c, false)} onDone={refresh} />;
  return (
    <Chat
      participant={state.me.pid_code || state.me.participant}
      models={state.me.models}
      lang={lang}
      onLangChange={(c) => applyLang(c, true)}
      onLogout={async () => {
        await api.logout();
        setState({ loading: false, me: null });
      }}
    />
  );
}
