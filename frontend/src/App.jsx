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
          data-track={`lang:${code}`}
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
const MAX_PROMPT_CHARS = 1000;

function RatingControls({
  t,
  model,
  modelTrust,
  trustScore,
  sourceTrust,
  sourceNa,
  comment,
  onModelTrust,
  onTrust,
  onSource,
  onNa,
  onSaveComment,
  saved,
}) {
  const [draft, setDraft] = useState(comment || "");
  const [commentSaved, setCommentSaved] = useState(false);

  useEffect(() => {
    setDraft(comment || "");
  }, [comment]);

  const isLowTrust =
    (modelTrust !== null && modelTrust <= 3) ||
    (trustScore !== null && trustScore <= 3) ||
    (!sourceNa && sourceTrust !== null && sourceTrust <= 3);
  const showComment = isLowTrust || Boolean(comment);

  async function submitComment(e) {
    e.preventDefault();
    await onSaveComment(draft);
    setCommentSaved(true);
  }

  return (
    <div className="rating-rows">
      <div className="rating-row">
        <div className="rating-label">
          <span>
            {t.modelTrustPrefix}
            {model ? ` (${model})` : ""}
          </span>
          <small>{t.trustScaleHint}</small>
        </div>
        <div className="scale" role="group" aria-label={t.modelTrustPrefix}>
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              data-track={`rate:model:${model || "ai"}:${n}`}
              className={`scale-btn ${modelTrust === n ? "selected" : ""}`}
              aria-pressed={modelTrust === n}
              onClick={() => onModelTrust(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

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
              data-track={`rate:response:${model || "ai"}:${n}`}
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
              data-track={`rate:source:${model || "ai"}:${n}`}
              className={`scale-btn ${!sourceNa && sourceTrust === n ? "selected" : ""}`}
              aria-pressed={!sourceNa && sourceTrust === n}
              onClick={() => onSource(n)}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            data-track={`rate:source:${model || "ai"}:na`}
            className={`scale-btn na ${sourceNa ? "selected" : ""}`}
            aria-pressed={Boolean(sourceNa)}
            title={t.naTitle}
            onClick={onNa}
          >
            {t.na}
          </button>
        </div>
      </div>

      {showComment && (
        <form className="rating-comment" onSubmit={submitComment}>
          <label className="rating-comment-label">{t.lowTrustPrompt}</label>
          <textarea
            rows={2}
            maxLength={1000}
            data-track="rating-comment-input"
            placeholder={t.commentPlaceholder}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setCommentSaved(false);
            }}
          />
          <div className="rating-comment-actions">
            {commentSaved && <span className="rating-saved">{t.commentSaved}</span>}
            <button
              type="submit"
              className="btn-comment"
              data-track="rating-comment-save"
              disabled={!draft.trim()}
            >
              {t.saveComment}
            </button>
          </div>
        </form>
      )}
      {saved && !commentSaved && <span className="rating-saved">{t.saved}</span>}
    </div>
  );
}

const URL_RE = /(https?:\/\/[^\s<>()[\]"']+)/g;

function renderRichText(text, onLinkClick) {
  if (!text) return null;
  const parts = text.split(URL_RE);
  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      // Strip trailing sentence punctuation from detected URLs
      const cleaned = part.replace(/[.,;:!?]+$/, "");
      const trailing = part.slice(cleaned.length);
      return (
        <span key={idx}>
          <a
            href={cleaned}
            target="_blank"
            rel="noopener noreferrer"
            data-track="source-link"
            onClick={() => onLinkClick?.(cleaned)}
          >
            {cleaned}
          </a>
          {trailing}
        </span>
      );
    }
    return part;
  });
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
  const [copiedId, setCopiedId] = useState(null);
  const endRef = useRef(null);
  // Tracks active reading/inspection time & first keystroke after the latest assistant reply
  const activeTurnRef = useRef({ turnId: null, visibleSince: null, activeMs: 0, firstKeystrokeAt: null });

  function snapshotActiveTurn(reset = false) {
    const cur = activeTurnRef.current;
    if (!cur.turnId) return null;
    let totalMs = cur.activeMs;
    if (cur.visibleSince !== null && document.visibilityState === "visible") {
      totalMs += Math.max(0, Date.now() - cur.visibleSince);
    }
    const snap = {
      turnId: cur.turnId,
      add_tab_active_ms: Math.round(totalMs),
      first_keystroke_at: cur.firstKeystrokeAt,
    };
    if (reset) {
      cur.activeMs = 0;
      cur.visibleSince = document.visibilityState === "visible" ? Date.now() : null;
    }
    return snap;
  }

  function flushActiveTurn(clearTurn = false) {
    const snap = snapshotActiveTurn(true);
    if (clearTurn) {
      activeTurnRef.current = { turnId: null, visibleSince: null, activeMs: 0, firstKeystrokeAt: null };
    }
    if (snap && (snap.add_tab_active_ms > 0 || snap.first_keystroke_at !== null)) {
      api.turnTelemetryBeacon(snap.turnId, {
        add_tab_active_ms: snap.add_tab_active_ms,
        first_keystroke_at: snap.first_keystroke_at,
      });
    }
  }

  function startTrackingTurn(turnId) {
    if (!turnId) return;
    activeTurnRef.current = {
      turnId,
      visibleSince: document.visibilityState === "visible" ? Date.now() : null,
      activeMs: 0,
      firstKeystrokeAt: null,
    };
  }

  const loadConvs = () => api.conversations().then(setConvs).catch(() => {});
  useEffect(() => {
    loadConvs();
    api.event("page_view");
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  useEffect(() => {
    function onVisibility() {
      const cur = activeTurnRef.current;
      if (!cur.turnId) return;
      if (document.visibilityState === "hidden") {
        flushActiveTurn(false);
        cur.visibleSince = null;
      } else {
        cur.visibleSince = Date.now();
      }
    }
    function onPageHide() {
      flushActiveTurn(false);
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      flushActiveTurn(true);
    };
  }, []);

  async function open(id) {
    flushActiveTurn(true);
    setCid(id);
    setError("");
    setMenuOpen(false);
    api.event("open_chat", id);
    const loaded = await api.conversation(id);
    setMessages(loaded);
    const lastAssistant = [...loaded].reverse().find((m) => m.role === "assistant" && m.turn_id);
    if (lastAssistant) startTrackingTurn(lastAssistant.turn_id);
  }

  function newChat() {
    flushActiveTurn(true);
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
    const nextModelTrust = patch.model_trust !== undefined ? patch.model_trust : current.model_trust ?? null;
    const nextTrust = patch.trust_score !== undefined ? patch.trust_score : current.trust_score ?? null;
    const nextNa = patch.source_na !== undefined ? patch.source_na : Boolean(current.source_na);
    const nextSource = nextNa ? null : patch.source_trust !== undefined ? patch.source_trust : current.source_trust ?? null;
    const nextComment = patch.comment !== undefined ? patch.comment : current.comment ?? "";

    setMessages((ms) =>
      ms.map((m) =>
        m.id === messageId
          ? {
              ...m,
              model_trust: nextModelTrust,
              trust_score: nextTrust,
              source_trust: nextSource,
              source_na: nextNa,
              comment: nextComment,
              ratingSaved: true,
            }
          : m
      )
    );
    try {
      const payload = {
        model_trust: nextModelTrust,
        trust_score: nextTrust,
        source_trust: nextSource,
        source_na: nextNa,
        prompted_by: "inline",
      };
      if (patch.comment !== undefined) payload.comment = patch.comment;
      await api.rateMessage(messageId, payload);
    } catch (err) {
      setError(translateError(lang, err.message));
    }
  }

  function trackClick(e) {
    const el = e.target?.closest?.("button, a, select, input, textarea, [data-track]");
    if (!el) return;
    const label =
      el.dataset?.track ||
      el.id ||
      el.getAttribute("aria-label") ||
      el.getAttribute("title") ||
      el.tagName.toLowerCase();
    api.event("click", cid, String(label).slice(0, 180));
  }

  async function copyResponse(m) {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId((cur) => (cur === m.id ? null : cur)), 1800);
    } catch {}
    if (m.turn_id) api.turnTelemetry(m.turn_id, { copied_response: true });
  }

  function recordFirstKeystroke(e) {
    if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape"].includes(e.key)) return;
    const cur = activeTurnRef.current;
    if (cur.turnId && cur.firstKeystrokeAt === null) {
      cur.firstKeystrokeAt = Date.now() / 1000;
      api.turnTelemetry(cur.turnId, { first_keystroke_at: cur.firstKeystrokeAt });
    }
  }

  async function send(e, preset, regenOpts = null) {
    e?.preventDefault();
    const message = (preset ?? text).trim();
    if (!message || busy) return;
    const prevSnap = snapshotActiveTurn(true);
    activeTurnRef.current = { turnId: null, visibleSince: null, activeMs: 0, firstKeystrokeAt: null };

    if (!regenOpts) setText("");
    setError("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: message }, { role: "assistant", content: "", model }]);
    let completedTurnId = null;
    try {
      await streamChat(
        {
          conversation_id: cid,
          model,
          message,
          is_regenerate: Boolean(regenOpts),
          regenerate_turn_id: regenOpts?.turnId ?? null,
          prev_turn_id: prevSnap?.turnId ?? null,
          prev_first_keystroke_at: prevSnap?.first_keystroke_at ?? null,
          prev_tab_active_ms: prevSnap?.add_tab_active_ms ?? 0,
        },
        (ev) => {
          if (ev.cid) setCid(ev.cid);
          if (ev.t)
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, content: last.content + ev.t };
              return copy;
            });
          if (ev.error) setError(translateError(lang, ev.error));
          if (ev.done) {
            if (ev.turn_id) completedTurnId = ev.turn_id;
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = {
                ...last,
                id: ev.message_id || last.id,
                turn_id: ev.turn_id || last.turn_id,
              };
              return copy;
            });
          }
        }
      );
      if (completedTurnId) startTrackingTurn(completedTurnId);
      loadConvs();
    } catch (err) {
      setError(translateError(lang, err.message));
      setMessages((m) => m.filter((x, i) => !(i === m.length - 1 && !x.content)));
    } finally {
      setBusy(false);
    }
  }

  function handleRegenerate(assistantIdx, m) {
    if (busy) return;
    let promptText = null;
    for (let j = assistantIdx - 1; j >= 0; j--) {
      if (messages[j].role === "user") {
        promptText = messages[j].content;
        break;
      }
    }
    if (!promptText) return;
    send(null, promptText, { turnId: m.turn_id ?? null });
  }

  return (
    <div className="layout" onClickCapture={trackClick}>
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <img src="/logo.png" alt="Public Tech Media Lab" />
          <b>Newsroom<br />Chat Lab</b>
        </div>
        <button id="new-chat" data-track="new-chat" className="new" onClick={newChat}>{Icon.plus} {t.newChat}</button>
        <p className="side-title">{t.yourChats}</p>
        <ul>
          {convs.length === 0 && <li className="empty">{t.noChats}</li>}
          {convs.map((c) => (
            <li key={c.id} className={`conv ${c.id === cid ? "active" : ""}`}>
              <button className="title" data-track={`open-chat:${c.id}`} onClick={() => open(c.id)} title={c.title}>
                {(c.title || t.untitled).slice(0, 40)}
              </button>
              <button className="icon" data-track={`download-chat:${c.id}`} title={t.downloadChat} aria-label={t.downloadChat} onClick={() => download(c.id, c.title)}>
                {Icon.download}
              </button>
              <button className="icon del" data-track={`delete-chat:${c.id}`} title={t.deleteChat} aria-label={t.deleteChat} onClick={() => remove(c.id)}>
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
          <button
            className="link"
            id="logout-btn"
            data-track="logout"
            onClick={() => {
              flushActiveTurn(true);
              onLogout();
            }}
          >
            {t.logout}
          </button>
        </div>
      </aside>

      <section className="chat">
        <header>
          <button
            className="burger"
            data-track="toggle-menu"
            aria-label={t.openChatList}
            onClick={() => {
              setMenuOpen((v) => !v);
              api.event("toggle_menu", cid);
            }}
          >
            {Icon.menu}
          </button>
          <label htmlFor="model">{t.model}</label>
          <select
            id="model"
            data-track="model-select"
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
                {t.starters.map((s, idx) => (
                  <button
                    key={s}
                    className="starter"
                    data-track={`starter:${idx + 1}`}
                    onClick={() => {
                      api.event("starter_click", cid, `starter:${idx + 1}`);
                      send(null, s);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => {
            const isAssistantDone = m.role === "assistant" && m.id && m.content && !m.content.startsWith("[error:");
            const isLatestAssistant = isAssistantDone && i === messages.length - 1;
            return (
              <div
                key={m.id || i}
                className={`msg ${m.role}`}
                onCopy={
                  m.role === "assistant" && m.turn_id
                    ? () => api.turnTelemetry(m.turn_id, { copied_response: true })
                    : undefined
                }
              >
                {m.role === "assistant" && m.model && (
                  <div className="msg-head">
                    <small className="tag">{m.model}</small>
                    {isAssistantDone && (
                      <div className="msg-actions">
                        <button
                          type="button"
                          className="msg-action"
                          data-track={`copy-response:${m.turn_id || m.id}`}
                          onClick={() => copyResponse(m)}
                        >
                          {copiedId === m.id ? t.copied : t.copy}
                        </button>
                        {isLatestAssistant && (
                          <button
                            type="button"
                            className="msg-action"
                            data-track={`regenerate:${m.turn_id || m.id}`}
                            disabled={busy}
                            onClick={() => handleRegenerate(i, m)}
                          >
                            {t.regenerate}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="msg-body">
                  {m.content
                    ? m.role === "assistant"
                      ? renderRichText(m.content, (url) => {
                          if (m.turn_id) {
                            api.turnTelemetry(m.turn_id, { clicked_link_or_source: true, link_url: url });
                          }
                        })
                      : m.content
                    : busy && i === messages.length - 1
                      ? <span className="dots"><i /><i /><i /></span>
                      : ""}
                </div>
                {isAssistantDone && (
                  <div className="rating-bar">
                    <RatingControls
                      t={t}
                      model={m.model}
                      modelTrust={m.model_trust ?? null}
                      trustScore={m.trust_score ?? null}
                      sourceTrust={m.source_trust ?? null}
                      sourceNa={Boolean(m.source_na)}
                      comment={m.comment || ""}
                      saved={Boolean(m.ratingSaved)}
                      onModelTrust={(n) => saveRating(m.id, { model_trust: n })}
                      onTrust={(n) => saveRating(m.id, { trust_score: n })}
                      onSource={(n) => saveRating(m.id, { source_trust: n, source_na: false })}
                      onNa={() => saveRating(m.id, { source_trust: null, source_na: true })}
                      onSaveComment={(val) => saveRating(m.id, { comment: val })}
                    />
                  </div>
                )}
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {error && <p className="error bar">{error}</p>}
        <form className="composer" onSubmit={send}>
          <div className="composer-input">
            <textarea
              id="message"
              data-track="prompt-input"
              rows={2}
              maxLength={MAX_PROMPT_CHARS}
              placeholder={t.composerPlaceholder}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  send(e);
                } else {
                  recordFirstKeystroke(e);
                }
              }}
            />
            <span className={`char-count ${text.length >= MAX_PROMPT_CHARS ? "limit" : ""}`}>
              {text.length} / {MAX_PROMPT_CHARS}
            </span>
          </div>
          <button
            id="send-btn"
            data-track="send-prompt"
            disabled={busy || !text.trim() || text.trim().length > MAX_PROMPT_CHARS}
            aria-label={t.send}
          >
            {Icon.send}
            <span>{t.send}</span>
          </button>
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
