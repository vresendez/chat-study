export const LANGS = ["en", "nl", "es"];

export function normalizeLang(raw) {
  if (!raw) return null;
  const code = String(raw).trim().toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(code) ? code : null;
}

export function detectInitialLang() {
  try {
    const fromUrl = normalizeLang(new URLSearchParams(window.location.search).get("lang"));
    if (fromUrl) return fromUrl;
    const saved = normalizeLang(window.localStorage.getItem("ncl_lang"));
    if (saved) return saved;
    const browser = normalizeLang(window.navigator?.language);
    if (browser) return browser;
  } catch {}
  return "en";
}

export const COPY = {
  en: {
    loading: "Loading…",
    loginSubtitle: "Returning participants can sign in below with their Access Code (PID) and Email.",
    loginNotice:
      "Access is restricted to study participants. You must complete the study survey first to receive your personal access code.",
    pidLabel: "Access Code (PID)",
    pidPlaceholder: "e.g. NCL-123456-1",
    emailLabel: "Email",
    emailPlaceholder: "you@example.com",
    signIn: "Sign in",
    checking: "Checking…",
    newChat: "New chat",
    yourChats: "Your chats",
    noChats: "No chats yet",
    untitled: "Untitled",
    downloadChat: "Download chat",
    deleteChat: "Delete chat",
    deleteConfirm: "Delete this chat? It will disappear from your list.",
    logout: "Log out",
    openChatList: "Open chat list",
    model: "Model",
    welcomeTitle: "How can I help today?",
    welcomeSubtitle: "Pick a model above, then type a message or try one of these:",
    starters: [
      "Summarize the main arguments in a news story I paste in.",
      "Suggest five interview questions for a local city council reporter.",
      "Explain how to verify a viral photo before publishing it.",
    ],
    composerPlaceholder: "Type your message… (Enter to send, Shift+Enter for a new line)",
    send: "Send",
    you: "You",
    assistant: "Assistant",
    copy: "Copy",
    copied: "Copied",
    regenerate: "Regenerate",
    modelTrustPrefix: "I trust this model",
    trustLabel: "I trust this response",
    trustScaleHint: "1 = Strongly disagree · 7 = Strongly agree",
    sourceLabel: "I trust the sources",
    sourceScaleHint: "1–7 or N/A if no sources",
    na: "N/A",
    naTitle: "No sources provided / Not applicable",
    saved: "Saved",
    lowTrustPrompt: "You rated below the midpoint — could you tell us why?",
    commentPlaceholder: "Write a short explanation (optional)…",
    saveComment: "Save comment",
    commentSaved: "Comment saved",
    errors: {
      "Invalid access code or email.": "Invalid access code or email.",
      "Too many attempts. Try again in a few minutes.": "Too many attempts. Try again in a few minutes.",
      "Daily message limit reached. Please come back tomorrow.":
        "Daily message limit reached. Please come back tomorrow.",
      "Message must be between 1 and 1000 characters": "Message must be between 1 and 1000 characters.",
      "The model did not respond. Try again or pick another model.":
        "The model did not respond. Try again or pick another model.",
    },
  },
  nl: {
    loading: "Laden…",
    loginSubtitle: "Terugkerende deelnemers kunnen hieronder inloggen met hun toegangscode (PID) en e-mailadres.",
    loginNotice:
      "Toegang is beperkt tot deelnemers aan het onderzoek. Vul eerst de vragenlijst in om je persoonlijke toegangscode te ontvangen.",
    pidLabel: "Toegangscode (PID)",
    pidPlaceholder: "bijv. NCL-123456-1",
    emailLabel: "E-mailadres",
    emailPlaceholder: "jij@voorbeeld.nl",
    signIn: "Inloggen",
    checking: "Controleren…",
    newChat: "Nieuwe chat",
    yourChats: "Jouw chats",
    noChats: "Nog geen chats",
    untitled: "Zonder titel",
    downloadChat: "Chat downloaden",
    deleteChat: "Chat verwijderen",
    deleteConfirm: "Deze chat verwijderen? Hij verdwijnt uit je lijst.",
    logout: "Uitloggen",
    openChatList: "Chatlijst openen",
    model: "Model",
    welcomeTitle: "Waarmee kan ik je vandaag helpen?",
    welcomeSubtitle: "Kies hierboven een model en typ een bericht of probeer een voorbeeld:",
    starters: [
      "Vat de belangrijkste argumenten samen uit een nieuwsartikel dat ik plak.",
      "Stel vijf interviewvragen voor een lokale gemeenteraadsverslaggever.",
      "Leg uit hoe je een virale foto kunt verifiëren vóór publicatie.",
    ],
    composerPlaceholder: "Typ je bericht… (Enter om te verzenden, Shift+Enter voor een nieuwe regel)",
    send: "Verzenden",
    you: "Jij",
    assistant: "Assistent",
    copy: "Kopiëren",
    copied: "Gekopieerd",
    regenerate: "Opnieuw genereren",
    modelTrustPrefix: "Ik vertrouw dit model",
    trustLabel: "Ik vertrouw dit antwoord",
    trustScaleHint: "1 = Helemaal oneens · 7 = Helemaal eens",
    sourceLabel: "Ik vertrouw de bronnen",
    sourceScaleHint: "1–7 of N.v.t. bij geen bronnen",
    na: "N.v.t.",
    naTitle: "Geen bronnen genoemd / Niet van toepassing",
    saved: "Opgeslagen",
    lowTrustPrompt: "Je gaf een lage score — kun je kort uitleggen waarom?",
    commentPlaceholder: "Geef een korte toelichting (optioneel)…",
    saveComment: "Toelichting opslaan",
    commentSaved: "Toelichting opgeslagen",
    errors: {
      "Invalid access code or email.": "Ongeldige toegangscode of onjuist e-mailadres.",
      "Too many attempts. Try again in a few minutes.": "Te veel pogingen. Probeer het over enkele minuten opnieuw.",
      "Daily message limit reached. Please come back tomorrow.":
        "Dagelijkse berichtenlimiet bereikt. Kom morgen gerust terug.",
      "Message must be between 1 and 1000 characters": "Bericht moet tussen 1 en 1000 tekens lang zijn.",
      "The model did not respond. Try again or pick another model.":
        "Het model reageerde niet. Probeer het opnieuw of kies een ander model.",
    },
  },
  es: {
    loading: "Cargando…",
    loginSubtitle: "Quienes ya participaron pueden iniciar sesión abajo con su código de acceso (PID) y correo electrónico.",
    loginNotice:
      "El acceso está restringido a participantes del estudio. Primero debes completar la encuesta para recibir tu código de acceso personal.",
    pidLabel: "Código de acceso (PID)",
    pidPlaceholder: "ej. NCL-123456-1",
    emailLabel: "Correo electrónico",
    emailPlaceholder: "tu@ejemplo.com",
    signIn: "Iniciar sesión",
    checking: "Verificando…",
    newChat: "Nuevo chat",
    yourChats: "Tus chats",
    noChats: "Aún no hay chats",
    untitled: "Sin título",
    downloadChat: "Descargar chat",
    deleteChat: "Eliminar chat",
    deleteConfirm: "¿Eliminar este chat? Desaparecerá de tu lista.",
    logout: "Cerrar sesión",
    openChatList: "Abrir lista de chats",
    model: "Modelo",
    welcomeTitle: "¿En qué puedo ayudarte hoy?",
    welcomeSubtitle: "Elige un modelo arriba y escribe un mensaje o prueba una de estas opciones:",
    starters: [
      "Resume los argumentos principales de una noticia que voy a pegar.",
      "Sugiere cinco preguntas de entrevista para un periodista que cubre el ayuntamiento.",
      "Explica cómo verificar una foto viral antes de publicarla.",
    ],
    composerPlaceholder: "Escribe tu mensaje… (Enter para enviar, Shift+Enter para nueva línea)",
    send: "Enviar",
    you: "Tú",
    assistant: "Asistente",
    copy: "Copiar",
    copied: "Copiado",
    regenerate: "Regenerar",
    modelTrustPrefix: "Confío en este modelo",
    trustLabel: "Confío en esta respuesta",
    trustScaleHint: "1 = Totalmente en desacuerdo · 7 = Totalmente de acuerdo",
    sourceLabel: "Confío en las fuentes",
    sourceScaleHint: "1–7 o N/A si no hay fuentes",
    na: "N/A",
    naTitle: "Sin fuentes citadas / No aplica",
    saved: "Guardado",
    lowTrustPrompt: "Calificaste por debajo de la mitad — ¿puedes decirnos por qué?",
    commentPlaceholder: "Escribe una breve explicación (opcional)…",
    saveComment: "Guardar comentario",
    commentSaved: "Comentario guardado",
    errors: {
      "Invalid access code or email.": "Código de acceso o correo electrónico incorrecto.",
      "Too many attempts. Try again in a few minutes.": "Demasiados intentos. Inténtalo de nuevo en unos minutos.",
      "Daily message limit reached. Please come back tomorrow.":
        "Has alcanzado el límite diario de mensajes. Vuelve mañana.",
      "Message must be between 1 and 1000 characters": "El mensaje debe tener entre 1 y 1000 caracteres.",
      "The model did not respond. Try again or pick another model.":
        "El modelo no respondió. Inténtalo de nuevo o elige otro modelo.",
    },
  },
};

export function translateError(lang, message) {
  const dict = COPY[lang]?.errors || COPY.en.errors;
  return dict[message] || message;
}
