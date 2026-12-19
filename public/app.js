/* ==========================================================================
   BriefReady — final interface logic
   All account, sync, analysis, revision and export behaviour is preserved.
   ========================================================================== */
(function () {
  'use strict';

  // Views own their scroll position; never let the browser restore a stale
  // mid-page offset when the workspace reloads or is opened from history.
  if ('scrollRestoration' in history) {
    try { history.scrollRestoration = 'manual'; } catch { /* ignore */ }
  }

  const STORAGE_KEY = 'briefready_saved_projects_v1';
  const PREFS_KEY = 'briefready.preferences.v1';
  const IMPORT_OWNER_KEY = 'briefready_import_owner_v1';
  const MAX_SAVED_PROJECTS = 60;

  const DEMO_SCENARIOS = {
    whatsapp:
      "Hey bro! Need an app/website for my gym business asap. Should look super modern and clean like Nike, maybe users can book classes and pay online? Let's launch next month if possible, keep it budget-friendly. Tell me what you need!",
    scopeCreep:
      "Update from client: Thanks for the v1 brief! In addition to the core booking flow, we also need multi-branch admin roles, automated WhatsApp reminders, a loyalty points wallet, and Zapier webhooks before launch — still aiming for the same 6-week deadline and budget.",
    detailedSpec:
      "We are building a B2B SaaS analytics portal using Next.js, PostgreSQL, and Stripe Billing. Target audience: operations managers at 20–200 person logistics firms. Required MVP deliverables: SSO (Google/Microsoft), CSV/XLSX shipment import with row-level validation errors, role-based permissions (Admin, Analyst, Viewer), audit logs retained for 90 days, and automated weekly PDF digest emails. Target beta launch: 8 weeks from kickoff; budget cap: $18,000; acceptance requires staging UAT sign-off and 99.5% API uptime monitoring."
  };

  const DEMO_FOLLOWUP =
    "Update from client: Thanks for the v1 brief! In addition to the core booking flow, we also need multi-branch admin roles, automated WhatsApp reminders, a loyalty points wallet, and Zapier webhooks before launch — still aiming for the same 6-week deadline and budget.";

  const SCOPE_PRESETS = {
    'web-app': {
      label: 'Web App / MVP',
      deliverables: [
        'Discovery workshop and agreed success criteria',
        'Clickable core-flow wireframes',
        'User accounts, sign-in and role rules',
        'Core MVP feature build for agreed user stories',
        'Admin view for core data and records',
        'QA pass on supported browsers and devices',
        'Launch handover, documentation and training notes'
      ],
      prompts: [
        'Which user roles need different permissions at launch?',
        'Which features are must-have for the first release rather than later phases?',
        'What data must be stored, imported or exported?',
        'Which third-party services, payments or integrations are required?',
        'What measurable acceptance criteria define a finished launch?'
      ]
    },
    landing: {
      label: 'Landing Page',
      deliverables: [
        'Single-page layout and copy structure',
        'Responsive mobile and desktop design',
        'Lead capture form with agreed submission destination',
        'SEO metadata, sitemap and social preview setup',
        'Analytics and conversion event tracking',
        'Cross-browser QA and launch'
      ],
      prompts: [
        'What is the one primary conversion action for visitors?',
        'Do final copy, brand assets and logo files exist today?',
        'Where should form submissions be sent and who follows up?',
        'Which sections or pages are in scope now versus later?',
        'Will content be edited by your team or through a developer?'
      ]
    },
    mobile: {
      label: 'Mobile App',
      deliverables: [
        'Platform scope confirmed (iOS, Android or both)',
        'Core screen flows and navigation map',
        'Account and sign-in approach (if required)',
        'Core feature build for agreed platforms',
        'Push notification or messaging setup',
        'Device QA, store assets and submission support'
      ],
      prompts: [
        'Which platforms and minimum OS versions are required?',
        'Do users need accounts, or can the app work without login?',
        'Which device permissions and offline behaviours are needed?',
        'How will the app be tested and distributed (store, TestFlight, internal)?',
        'What launch date and store-review buffer should we plan for?'
      ]
    },
    'design-sprint': {
      label: 'UI / Design Sprint',
      deliverables: [
        'Discovery and design brief alignment',
        'Low-fidelity flows and wireframes',
        'High-fidelity UI screens for agreed key flows',
        'Reusable component and style tokens',
        'Interactive prototype for stakeholder review',
        'Handoff file with specs and assets'
      ],
      prompts: [
        'Which key screens or user flows must be designed in this sprint?',
        'What brand assets, content and reference examples exist today?',
        'How many revision rounds are included in the engagement?',
        'What deliverable format is expected (Figma, prototype, specs)?',
        'Which decisions need client feedback, and by when?'
      ]
    }
  };

  const DEMO_CLIENT_QA = [
    { match: /platform|mobile app|website|ios|android/i, answer: 'Responsive website first with a mobile-friendly booking flow; a native app can be phase 2.' },
    { match: /must-have|features|booking|payments|memberships/i, answer: 'Must-have for launch: class booking and online payments. Memberships and retail can wait.' },
    { match: /payment|refund|cancel/i, answer: 'Stripe card payments and pay-at-studio. Full refund up to 12 hours before class, otherwise class credit.' },
    { match: /budget|range|cost/i, answer: '$4,000–$6,000 for the launch scope; we can phase extras later.' },
    { match: /launch date|deadline|firm date|when/i, answer: 'Launch in 6 weeks from kickoff; bookings must be live on day one.' },
    { match: /manage|admin|who|staff|schedule/i, answer: 'The studio manager handles schedules and member questions; instructors need a simple roster view.' }
  ];

  const CLIENT_STATUS_LABELS = {
    approved: 'Approved',
    needs_adjustment: 'Needs Adjustment',
    unsure: 'Unsure / Question',
    '': 'No decision yet'
  };

  const GUARDRAIL_CLASSES = {
    included: { label: 'Included in scope', short: 'Included', cls: 'green' },
    creep: { label: 'Potential scope creep (change order)', short: 'Change order', cls: 'amber' },
    resolved: { label: 'Resolved gap', short: 'Resolved gap', cls: 'purple' }
  };

  const VIEW_META = {
    home: { title: 'Home', eyebrow: 'Overview' },
    workspace: { title: 'Workspace', eyebrow: '' },
    projects: { title: 'Projects', eyebrow: 'Library' },
    scope: { title: 'Scope Studio', eyebrow: 'Estimate' },
    settings: { title: 'Settings', eyebrow: 'Preferences' },
    profile: { title: 'Profile', eyebrow: 'Account' }
  };

  const DEFAULT_PREFS = {
    theme: 'light',
    accent: 'blue',
    motion: true,
    defaultMode: 'standard',
    clarityThreshold: 78,
    tone: 'Professional',
    modelBehavior: true,
    language: 'en',
    uiLanguage: 'en',
    notifications: { clarity: true, replies: true, weekly: true, marketing: false },
    exports: { questions: true, quotes: true }
  };

  const AUTH = { user: null, syncTimer: null, settingsTimer: null, status: 'signed-out' };

  const state = {
    activeId: null,
    title: '',
    status: 'Draft',
    mode: 'standard',
    rawText: '',
    domain: 'General Website',
    aiClarityPct: 0,
    clarityPct: 0,
    resolvedCount: 0,
    confirmed: [],
    unclear: [],
    missing: [],
    quotes: [],
    checklist: [],
    questions: [],
    revisions: [],
    activeRevIdx: -1,
    revisionSummary: null,
    undoStack: [],
    redoStack: [],
    isAnalysing: false,
    provider: null,
    modelUsed: null,
    fallbackUsed: false,
    analysisNotice: null,
    timerHandle: null,
    approvedShareToken: null,
    scopePreset: null,
    guardrail: { from: null, classes: {} },
    clientReview: null,
    clientMode: false,
    diffFrom: null,
    diffTo: 'current',
    scope: {
      team: 2,
      rate: 1800,
      polish: 'standard',
      off: [],
      signed: [false, false, false]
    }
  };

  const SHARE = { list: [], current: null, loading: false };
  const DEMO = { busy: false };
  let pendingClientCode = '';
  let clientSaveTimer = null;
  let clarityAnimFrame = 0;
  let clarityShown = 0;
  let clarityAnimTarget = null;

  const TRANSCRIPT = { rows: [], result: null, recording: false, recognizer: null, startedAt: 0, base: '', finalText: '', buffer: [], errorCode: '', fallbackWanted: false, sessionText: false, quickEnds: 0, restartTimer: null, stopLive: null };

  const SCOPE_CATALOG = [
    { key: 'auth', label: 'Accounts & roles', desc: 'Sign-up, login, role permissions', weeks: 1.6, cost: 0.9 },
    { key: 'payments', label: 'Online payments', desc: 'Checkout, invoices, refunds', weeks: 1.8, cost: 1.1 },
    { key: 'admin', label: 'Admin dashboard', desc: 'Manage content and orders', weeks: 1.9, cost: 1.2 },
    { key: 'notifications', label: 'Automated notifications', desc: 'Email, SMS or WhatsApp triggers', weeks: 1.1, cost: 0.6 },
    { key: 'analytics', label: 'Analytics & reporting', desc: 'Charts, exports, event tracking', weeks: 1.3, cost: 0.8 },
    { key: 'cms', label: 'Editable CMS', desc: 'Client updates content without devs', weeks: 1.2, cost: 0.7 },
    { key: 'integrations', label: 'Third-party integrations', desc: 'CRM, Zapier, calendar, webhooks', weeks: 1.5, cost: 1.0 },
    { key: 'ai', label: 'AI assistant', desc: 'Chat, summaries or recommendations', weeks: 2.2, cost: 1.6 },
    { key: 'mobile', label: 'Mobile apps', desc: 'Native iOS and Android shell', weeks: 3.4, cost: 2.4 },
    { key: 'loyalty', label: 'Loyalty & wallet', desc: 'Points, rewards, referrals', weeks: 1.7, cost: 1.0 },
    { key: 'multilang', label: 'Multi-language', desc: 'Localised content and routing', weeks: 1.0, cost: 0.5 },
    { key: 'seo', label: 'SEO & marketing pages', desc: 'Landing pages, meta, sitemap', weeks: 0.9, cost: 0.5 }
  ];

  let memoryHistory = [];
  let preferences = clonePrefs(DEFAULT_PREFS);
  let authMode = 'signin';
  let currentView = 'home';
  let sampleCycleIdx = 0;
  let projectFilter = 'all';
  let workspaceAutoSave = true;

  const $ = (id) => document.getElementById(id);

  const els = {
    requestInput: $('request-input'),
    charCount: $('char-count'),
    inputError: $('input-error'),
    inputHeading: $('input-heading'),
    modeStandardBtn: $('mode-standard-btn'),
    modeRevisionBtn: $('mode-revision-btn'),
    toggleContextBtn: $('toggle-context-btn'),
    contextChevron: $('context-chevron'),
    contextFields: $('context-fields'),
    metaTitle: $('meta-title'),
    metaDomain: $('meta-domain'),
    metaTimeline: $('meta-timeline'),
    metaBudget: $('meta-budget'),
    metaAudience: $('meta-audience'),
    analyseBtn: $('analyse-btn'),
    analyseSpinner: $('analyse-spinner'),
    analyseLabel: $('analyse-label'),
    analyseTimer: $('analyse-timer'),
    pasteBtn: $('paste-btn'),
    clearBtn: $('clear-btn'),
    cycleSamplesBtn: $('cycle-samples-btn'),
    samplesPanel: $('samples-panel'),
    syncIndicator: $('sync-indicator'),
    syncText: $('sync-text'),
    syncDot: $('sync-dot'),
    historySearch: $('history-search'),
    historyStatusFilter: $('history-status-filter'),
    historyList: $('history-list'),
    historyCount: $('history-count'),
    clearHistoryBtn: $('clear-history-btn'),
    clarityScoreLabel: $('clarity-score-label'),
    clarityScoreNumber: $('clarity-score-number'),
    clarityBandDesc: $('clarity-band-desc'),
    clarityBar: $('clarity-bar'),
    clarityBreakdown: $('clarity-breakdown'),
    clarityUpdated: $('clarity-updated'),
    resetClarityBtn: $('reset-clarity-btn'),
    tileScope: $('tile-scope'),
    tileScopeBar: $('tile-scope-bar'),
    tileAmbiguity: $('tile-ambiguity'),
    tileAmbiguityBar: $('tile-ambiguity-bar'),
    tileCompleteness: $('tile-completeness'),
    tileCompletenessBar: $('tile-completeness-bar'),
    tileRisks: $('tile-risks'),
    tileRisksBar: $('tile-risks-bar'),
    emptyState: $('empty-state'),
    activeToolbar: $('active-toolbar'),
    activeProjectTitle: $('active-project-title'),
    activeProjectStatus: $('active-project-status'),
    activeVersionPill: $('active-version-pill'),
    undoBtn: $('undo-btn'),
    redoBtn: $('redo-btn'),
    duplicateRevBtn: $('duplicate-rev-btn'),
    revisionPills: $('revision-pills'),
    revisionSummaryPanel: $('revision-summary-panel'),
    revisionClarityBadge: $('revision-clarity-badge'),
    revCreepList: $('rev-creep-list'),
    revUnchangedList: $('rev-unchanged-list'),
    revImpactList: $('rev-impact-list'),
    outputGrid: $('output-grid'),
    footerStatusBadge: $('footer-status-badge'),
    detectedTypeBadge: $('detected-type-badge'),
    heroDomainBadge: $('hero-domain-badge'),
    serviceBanner: $('service-banner'),
    summaryStats: $('summary-stats'),
    copyClientMsgBtn: $('copy-client-msg-btn'),
    copyHandoffBtn: $('copy-handoff-btn'),
    downloadMdBtn: $('download-md-btn'),
    copyFullBtn: $('copy-full-btn'),
    copyQuestionsBtn: $('copy-questions-btn'),
    scanContainer: $('scan-container'),
    cloudStatusLine: $('cloud-status-line'),
    authOpenBtn: $('auth-open-btn'),
    authAccountBtn: $('auth-account-btn'),
    authAccountEmail: $('auth-account-email'),
    accountInitial: $('account-initial'),
    authGate: $('auth-gate'),
    authGateTitle: $('auth-gate-title'),
    authGateSubtitle: $('auth-gate-subtitle'),
    authTabSignin: $('auth-tab-signin'),
    authTabSignup: $('auth-tab-signup'),
    authModeCopy: $('auth-mode-copy'),
    authDemoFill: $('auth-demo-fill'),
    authDemoUsername: $('auth-demo-username'),
    authDemoPassword: $('auth-demo-password'),
    authGoogleBtn: $('auth-google-btn'),
    authUsername: $('auth-username'),
    authPassword: $('auth-password'),
    authConfirm: $('auth-confirm'),
    authConfirmWrap: $('auth-confirm-wrap'),
    authPasswordHint: $('auth-password-hint'),
    authTogglePassword: $('auth-toggle-password'),
    authError: $('auth-error'),
    authInfo: $('auth-info'),
    authSubmit: $('auth-submit'),
    authSubmitLabel: $('auth-submit-label'),
    authForm: $('auth-form'),
    authForgot: $('auth-forgot'),
    accountModal: $('account-modal'),
    accountBackdrop: $('account-backdrop'),
    accountCloseBtn: $('account-close-btn'),
    accountUsername: $('account-username'),
    authSyncStatus: $('auth-sync-status'),
    authSyncNowBtn: $('auth-sync-now-btn'),
    authSignoutBtn: $('auth-signout-btn'),
    textModal: $('text-modal'),
    textModalTitle: $('text-modal-title'),
    textModalSub: $('text-modal-sub'),
    textModalBody: $('text-modal-body'),
    textModalCopy: $('text-modal-copy'),
    textModalDownload: $('text-modal-download'),
    voiceModal: $('voice-modal'),
    voiceOpenBtn: $('voice-open-btn'),
    voiceCloseBtn: $('voice-modal-close'),
    voiceBackdrop: $('voice-modal-backdrop'),
    confirmModal: $('confirm-modal'),
    confirmTitle: $('confirm-title'),
    confirmBody: $('confirm-body'),
    confirmOk: $('confirm-ok'),
    confirmCancel: $('confirm-cancel'),
    toast: $('toast'),
    toastMsg: $('toast-msg')
  };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const pct = (n) => clamp(Math.round(Number(n) || 0), 0, 100);

  function clonePrefs(source) {
    return {
      ...source,
      notifications: { ...source.notifications },
      exports: { ...source.exports }
    };
  }

  function setText(id, value) {
    const node = $(id);
    if (node) node.textContent = String(value);
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function timeAgo(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return 'Just now';
    const mins = Math.round(diff / 60000);
    if (mins < 60) return mins + 'm ago';
    const hours = Math.round(diff / 3600000);
    if (hours < 24) return hours + 'h ago';
    const days = Math.round(diff / 86400000);
    if (days < 30) return days + 'd ago';
    return formatDate(date);
  }

  function initials(name) {
    return String(name || 'B').trim().slice(0, 1).toUpperCase() || 'B';
  }

  /* ---------- Toast & clipboard ------------------------------------------ */

  function showToast(message) {
    if (!els.toast) return;
    els.toastMsg.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast('Copy unavailable in this browser.');
    }
    document.body.removeChild(area);
  }

  /* ---------- Modal helpers ---------------------------------------------- */

  function syncBodyLock() {
    const open = !els.authGate?.hidden
      || !els.accountModal?.hidden
      || !els.textModal?.hidden
      || !els.voiceModal?.hidden
      || !els.confirmModal?.hidden;
    document.body.classList.toggle('gate-open', Boolean(open));
    const shell = $('app-shell');
    if (shell) shell.inert = Boolean(open);
    // Overlays must never inherit the inert state applied to the page behind them.
    [els.authGate, els.accountModal, els.textModal, els.voiceModal, els.confirmModal].forEach((node) => {
      if (node && node.inert) node.inert = false;
    });
  }

  function openAccountModal() {
    if (!els.accountModal) return;
    els.accountModal.hidden = false;
    renderAccountSurfaces();
    setSyncStatus(AUTH.status);
    syncBodyLock();
  }

  function closeAccountModal() {
    if (!els.accountModal) return;
    els.accountModal.hidden = true;
    syncBodyLock();
  }

  let artifactText = '';
  let artifactFile = 'BriefReady-brief.md';

  function openArtifact({ title, sub, text, filename }) {
    if (!els.textModal) return;
    artifactText = text;
    artifactFile = filename || 'BriefReady-brief.md';
    els.textModalTitle.textContent = title || 'Preview';
    els.textModalSub.textContent = sub || 'Copy it, or download it as a file.';
    els.textModalBody.textContent = text;
    els.textModalDownload.textContent = 'Download .md';
    els.textModal.hidden = false;
    syncBodyLock();
  }

  function closeArtifact() {
    if (!els.textModal) return;
    els.textModal.hidden = true;
    syncBodyLock();
  }

  let confirmResolve = null;

  function askConfirm({ title, body, okLabel, tone }) {
    if (!els.confirmModal) return Promise.resolve(window.confirm(body || title));
    els.confirmTitle.textContent = title || 'Are you sure?';
    els.confirmBody.textContent = body || 'This action cannot be undone.';
    els.confirmOk.textContent = okLabel || 'Confirm';
    els.confirmOk.className = 'btn btn-sm ' + (tone === 'primary' ? 'btn-primary' : 'btn-danger');
    els.confirmModal.hidden = false;
    syncBodyLock();
    return new Promise((resolve) => { confirmResolve = resolve; });
  }

  function settleConfirm(value) {
    if (!els.confirmModal) return;
    els.confirmModal.hidden = true;
    syncBodyLock();
    const fn = confirmResolve;
    confirmResolve = null;
    if (fn) fn(value);
  }

  /* ---------- Preferences ------------------------------------------------ */

  function loadPreferences() {
    preferences = clonePrefs(DEFAULT_PREFS);
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (['light', 'dark', 'system'].includes(saved.theme)) preferences.theme = saved.theme;
          if (['blue', 'violet', 'teal', 'amber'].includes(saved.accent)) preferences.accent = saved.accent;
          if (typeof saved.motion === 'boolean') preferences.motion = saved.motion;
          if (saved.defaultMode === 'revision' || saved.defaultMode === 'standard') preferences.defaultMode = saved.defaultMode;
          if (Number.isFinite(Number(saved.clarityThreshold))) preferences.clarityThreshold = clamp(Number(saved.clarityThreshold), 40, 95);
          if (['Professional', 'Friendly', 'Concise'].includes(saved.tone)) preferences.tone = saved.tone;
          if (typeof saved.modelBehavior === 'boolean') preferences.modelBehavior = saved.modelBehavior;
          if (typeof saved.language === 'string') preferences.language = saved.language;
          if (typeof saved.uiLanguage === 'string') preferences.uiLanguage = saved.uiLanguage;
          if (saved.notifications && typeof saved.notifications === 'object') {
            ['clarity', 'replies', 'weekly', 'marketing'].forEach((key) => {
              if (typeof saved.notifications[key] === 'boolean') preferences.notifications[key] = saved.notifications[key];
            });
          }
          if (saved.exports && typeof saved.exports === 'object') {
            ['questions', 'quotes'].forEach((key) => {
              if (typeof saved.exports[key] === 'boolean') preferences.exports[key] = saved.exports[key];
            });
          }
        }
      }
    } catch { /* ignore */ }
    applyPreferences({ silent: true });
  }

  function savePreferences() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(preferences)); } catch { /* ignore */ }
    queuePrefsSync();
  }

  function resolvedTheme() {
    if (preferences.theme !== 'system') return preferences.theme;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme() {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme();
    root.dataset.themeChoice = preferences.theme;
    root.dataset.accent = preferences.accent;
    root.classList.toggle('motion-off', !preferences.motion);
  }

  function applyPreferences(options = {}) {
    applyTheme();

    const setChecked = (id, value) => { const node = $(id); if (node) node.checked = Boolean(value); };
    const setValue = (id, value) => { const node = $(id); if (node) node.value = value; };

    document.querySelectorAll('[data-accent]').forEach((swatch) => {
      if (swatch.classList.contains('swatch')) {
        swatch.setAttribute('aria-pressed', String(swatch.getAttribute('data-accent') === preferences.accent));
      }
    });
    document.querySelectorAll('[data-theme-option]').forEach((button) => {
      button.classList.toggle('is-active', button.getAttribute('data-theme-option') === preferences.theme);
    });
    document.querySelectorAll('[data-tone]').forEach((button) => {
      button.classList.toggle('is-active', button.getAttribute('data-tone') === preferences.tone);
    });

    setChecked('settings-motion', preferences.motion);
    setChecked('settings-model-behavior', preferences.modelBehavior);
    setChecked('notif-clarity', preferences.notifications.clarity);
    setChecked('notif-replies', preferences.notifications.replies);
    setChecked('notif-weekly', preferences.notifications.weekly);
    setChecked('notif-marketing', preferences.notifications.marketing);
    setChecked('export-include-questions', preferences.exports.questions);
    setChecked('export-include-quotes', preferences.exports.quotes);
    setValue('settings-default-mode', preferences.defaultMode);
    setValue('settings-language', preferences.language);
    setValue('settings-language-ui', preferences.uiLanguage);

    const range = $('settings-clarity-threshold');
    if (range) {
      range.value = String(preferences.clarityThreshold);
      range.style.setProperty('--range-pct', ((preferences.clarityThreshold - 40) / (95 - 40) * 100) + '%');
    }
    setText('settings-threshold-value', preferences.clarityThreshold);

    renderSettingsAccount();
    renderSidebarIdentity();
    if (!options.silent) renderSettingsStatus('saved');
  }

  function queuePrefsSync() {
    if (!AUTH.user) return;
    clearTimeout(AUTH.settingsTimer);
    AUTH.settingsTimer = setTimeout(() => {
      syncUserSettings().catch((err) => {
        console.error('Settings sync failed:', err);
      });
    }, 900);
  }

  function markSettingsDirty() {
    renderSettingsStatus('dirty');
  }

  function renderSettingsStatus(status) {
    const wrap = $('settings-save-status');
    if (!wrap) return;
    wrap.classList.toggle('is-dirty', status === 'dirty');
    const label = wrap.querySelector('span:last-child');
    if (label) {
      label.textContent = status === 'dirty'
        ? 'Unsaved changes — autosave in a moment'
        : AUTH.user ? 'All changes saved to your account' : 'All changes saved to this device';
    }
  }

  /* ---------- Project model ---------------------------------------------- */

  function normStringArray(value) {
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()) : [];
  }

  function normChecklist(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => {
        if (typeof item === 'string') return { text: item.trim(), done: false };
        return {
          text: item && typeof item.text === 'string' ? item.text.trim() : '',
          done: Boolean(item && item.done)
        };
      })
      .filter((item) => item.text.length > 0);
  }

  function normIndexKey(key, limit) {
    const n = Number(key);
    return Number.isInteger(n) && n >= 0 && n < limit ? String(n) : '';
  }

  function normClientReview(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const answers = {};
    if (src.answers && typeof src.answers === 'object' && !Array.isArray(src.answers)) {
      Object.keys(src.answers).forEach((key) => {
        if (!/^\d+$/.test(key)) return;
        const value = typeof src.answers[key] === 'string' ? src.answers[key].trim().slice(0, 2000) : '';
        if (value) answers[Number(key)] = value;
      });
    }
    const checklist = {};
    if (src.checklist && typeof src.checklist === 'object' && !Array.isArray(src.checklist)) {
      Object.keys(src.checklist).forEach((key) => {
        if (!/^\d+$/.test(key)) return;
        const value = src.checklist[key];
        if (['approved', 'needs_adjustment', 'unsure'].includes(value)) checklist[Number(key)] = value;
      });
    }
    let snapshot = null;
    if (src.snapshot && typeof src.snapshot === 'object' && !Array.isArray(src.snapshot)) {
      snapshot = {
        title: typeof src.snapshot.title === 'string' ? src.snapshot.title.slice(0, 160) : '',
        domain: typeof src.snapshot.domain === 'string' ? src.snapshot.domain.slice(0, 120) : '',
        questions: normStringArray(src.snapshot.questions).slice(0, 40).map((q) => q.slice(0, 2000)),
        checklist: Array.isArray(src.snapshot.checklist)
          ? src.snapshot.checklist.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 2000)).slice(0, 40)
          : []
      };
    }
    return {
      answers,
      checklist,
      name: typeof src.name === 'string' ? src.name.trim().slice(0, 80) : '',
      note: typeof src.note === 'string' ? src.note.trim().slice(0, 2000) : '',
      updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : null,
      importedAt: typeof src.importedAt === 'string' ? src.importedAt : null,
      followUps: normStringArray(src.followUps).slice(0, 20),
      simulated: Boolean(src.simulated),
      snapshot,
      clientId: typeof src.clientId === 'string' && src.clientId.trim() ? src.clientId.trim().slice(0, 120) : null
    };
  }

  function normGuardrail(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const from = Number.isInteger(src.from) && src.from >= 0 ? src.from : null;
    const classes = {};
    const source = src.classes && typeof src.classes === 'object' && !Array.isArray(src.classes) ? src.classes : {};
    Object.keys(source).slice(0, 240).forEach((key) => {
      const entry = source[key];
      if (!entry || typeof entry !== 'object' || !GUARDRAIL_CLASSES[entry.cls]) return;
      classes[String(key).slice(0, 260)] = {
        cls: entry.cls,
        note: typeof entry.note === 'string' ? entry.note.trim().slice(0, 320) : ''
      };
    });
    return { from, classes };
  }

  function normPresetKey(value) {
    return value && SCOPE_PRESETS[value] ? value : null;
  }

  function deriveProjectTitle(text, fallback) {
    const firstLine = String(text || '').trim().split('\n')[0].trim();
    if (!firstLine) return fallback || 'Untitled Project';
    return firstLine.length > 44 ? firstLine.slice(0, 44).trimEnd() + '…' : firstLine;
  }

  function normBrief(rawBrief) {
    const src = rawBrief && typeof rawBrief === 'object' ? rawBrief : {};
    const score = Math.round(Number(src.clarityPct));
    return {
      domain: typeof src.domain === 'string' && src.domain.trim() ? src.domain.trim() : 'General Website',
      clarityPct: Number.isFinite(score) ? clamp(score, 0, 100) : 0,
      confirmed: normStringArray(src.confirmed),
      unclear: normStringArray(src.unclear),
      missing: normStringArray(src.missing),
      quotes: normStringArray(src.quotes),
      checklist: normChecklist(src.checklist),
      questions: normStringArray(src.questions)
    };
  }

  function migrateProject(raw) {
    const brief = normBrief(raw && (raw.brief || raw));
    const rawText = raw && typeof raw.rawText === 'string' ? raw.rawText : '';
    const title = (raw && raw.title && String(raw.title).trim()) || deriveProjectTitle(rawText, brief.domain);
    const revisions = Array.isArray(raw && raw.revisions)
      ? raw.revisions.map((rev) => (
          rev && typeof rev === 'object'
            ? { ...rev, brief: rev.brief ? normBrief(rev.brief) : rev.brief }
            : rev
        ))
      : [];
    const savedActiveRevIdx = Number(raw && raw.activeRevIdx);

    return {
      id: (raw && raw.id) || ('proj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      title,
      status: ['Draft', 'Questions Sent', 'Client Approved', 'Revised', 'Archived'].includes(raw && raw.status) ? raw.status : 'Draft',
      savedAt: (raw && raw.savedAt) || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      updatedAt: (raw && raw.updatedAt) || null,
      rawText,
      domain: brief.domain,
      aiClarityPct: Number.isFinite(Number(raw && raw.aiClarityPct)) ? Number(raw.aiClarityPct) : (Number(brief.clarityPct) || 0),
      clarityPct: Number(brief.clarityPct) || 0,
      resolvedCount: Number(raw && raw.resolvedCount) || 0,
      brief,
      revisions,
      activeRevIdx: Number.isInteger(savedActiveRevIdx) && savedActiveRevIdx >= 0 && savedActiveRevIdx < revisions.length
        ? savedActiveRevIdx
        : (revisions.length ? revisions.length - 1 : -1),
      revisionSummary: (raw && raw.revisionSummary) || null,
      meta: raw && raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? raw.meta : {},
      provider: raw && typeof raw.provider === 'string' ? raw.provider : null,
      modelUsed: raw && typeof raw.modelUsed === 'string' ? raw.modelUsed : null,
      fallbackUsed: Boolean(raw && raw.fallbackUsed),
      approvedShareToken: raw && typeof raw.approvedShareToken === 'string' ? raw.approvedShareToken : null,
      preset: normPresetKey(raw && raw.preset),
      guardrail: normGuardrail(raw && raw.guardrail),
      clientReview: normClientReview(raw && raw.clientReview),
      scope: normScope(raw && raw.scope)
    };
  }

  function loadLocalHistoryOnce() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) memoryHistory = parsed.map(migrateProject);
      }
    } catch {
      memoryHistory = [];
    }
  }

  function readHistory() {
    return memoryHistory;
  }

  function writeHistory(items) {
    memoryHistory = items.slice(0, MAX_SAVED_PROJECTS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryHistory));
    } catch {
      showToast('Local storage full; kept latest in memory.');
    }
    renderAppSurface();
  }

  function savedProjects() {
    return readHistory();
  }

  function projectQuestions(project) {
    const list = (project && project.brief && project.brief.questions) || (project && project.questions);
    return Array.isArray(list) ? list : [];
  }

  function projectVersion(project) {
    const count = Array.isArray(project && project.revisions) ? project.revisions.length : 0;
    return 'v' + Math.max(1, count);
  }

  function latestProject() {
    const all = savedProjects();
    return all.length ? all[0] : null;
  }

  function currentBriefObject() {
    return {
      domain: state.domain,
      clarityPct: state.clarityPct,
      confirmed: state.confirmed.slice(),
      unclear: state.unclear.slice(),
      missing: state.missing.slice(),
      quotes: state.quotes.slice(),
      checklist: state.checklist.map((item) => ({ text: item.text, done: Boolean(item.done) })),
      questions: state.questions.slice()
    };
  }

  function collectMetaHints() {
    return {
      title: els.metaTitle ? els.metaTitle.value.trim() : '',
      domainHint: els.metaDomain ? els.metaDomain.value.trim() : '',
      timelineHint: els.metaTimeline ? els.metaTimeline.value.trim() : '',
      budgetHint: els.metaBudget ? els.metaBudget.value.trim() : '',
      audience: els.metaAudience ? els.metaAudience.value.trim() : ''
    };
  }

  function applyMetaHints(meta) {
    const m = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {};
    if (els.metaTitle) els.metaTitle.value = typeof m.title === 'string' ? m.title : '';
    if (els.metaDomain) els.metaDomain.value = typeof m.domainHint === 'string' ? m.domainHint : '';
    if (els.metaTimeline) els.metaTimeline.value = typeof m.timelineHint === 'string' ? m.timelineHint : '';
    if (els.metaBudget) els.metaBudget.value = typeof m.budgetHint === 'string' ? m.budgetHint : '';
    if (els.metaAudience) els.metaAudience.value = typeof m.audience === 'string' ? m.audience : '';
  }

  function syncActiveRevisionSnapshot() {
    if (!state.revisions.length) return;
    const idx = Number.isInteger(state.activeRevIdx) && state.activeRevIdx >= 0 && state.activeRevIdx < state.revisions.length
      ? state.activeRevIdx
      : state.revisions.length - 1;
    const rev = state.revisions[idx];
    if (!rev) return;
    rev.brief = currentBriefObject();
    rev.revisionSummary = state.revisionSummary || null;
  }

  function buildProjectEntry() {
    syncActiveRevisionSnapshot();
    const brief = currentBriefObject();
    return {
      id: state.activeId || ('proj_' + Date.now()),
      title: state.title.trim() || deriveProjectTitle(state.rawText, state.domain),
      status: state.status,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      updatedAt: new Date().toISOString(),
      rawText: state.rawText,
      domain: state.domain,
      aiClarityPct: state.aiClarityPct,
      clarityPct: state.clarityPct,
      resolvedCount: state.resolvedCount,
      brief,
      revisions: state.revisions.map((rev) => ({
        ...rev,
        brief: rev && rev.brief ? normBrief(rev.brief) : rev && rev.brief
      })),
      activeRevIdx: state.activeRevIdx,
      revisionSummary: state.revisionSummary,
      meta: collectMetaHints(),
      provider: state.provider,
      modelUsed: state.modelUsed,
      fallbackUsed: Boolean(state.fallbackUsed),
      approvedShareToken: state.approvedShareToken || null,
      preset: normPresetKey(state.scopePreset),
      guardrail: normGuardrail({ ...state.guardrail, from: state.guardrail && state.guardrail.from != null ? state.guardrail.from : state.diffFrom }),
      clientReview: normClientReview(state.clientReview),
      scope: normScope(state.scope)
    };
  }

  function saveCurrentProject() {
    if (!state.rawText.trim() && !state.activeId) return;
    const list = readHistory().slice();
    const entry = buildProjectEntry();

    state.activeId = entry.id;
    updateRevisionAvailability();
    const idx = list.findIndex((project) => project.id === entry.id);
    if (idx >= 0) list.splice(idx, 1);
    list.unshift(entry);
    writeHistory(list);
    renderHistory();
    renderWorkspaceChrome();
    scheduleCloudSync();
  }

  /* ---------- Accounts and cloud sync ------------------------------------ */

  async function apiRequest(url, options = {}) {
    const config = { credentials: 'same-origin', cache: 'no-store', ...options };
    if (config.body && !config.headers) config.headers = { 'Content-Type': 'application/json' };
    let requestTimer = 0;
    if (!config.signal && typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      config.signal = controller.signal;
      requestTimer = setTimeout(() => controller.abort(), 25000);
    }
    try {
      const response = await fetch(url, config);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error((data && data.error) || 'Something went wrong. Please try again.');
        error.status = response.status;
        error.code = data && data.code;
        throw error;
      }
      return data;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutError = new Error('The request timed out. Please try again.');
        timeoutError.code = 'TIMEOUT';
        throw timeoutError;
      }
      throw err;
    } finally {
      if (requestTimer) clearTimeout(requestTimer);
    }
  }

  function setSyncStatus(status) {
    AUTH.status = status;
    const map = {
      'signed-out': { text: 'Not signed in', dot: '', line: 'Sign in to sync your projects.' },
      saving: { text: 'Saving changes…', dot: 'is-saving', line: 'Saving changes…' },
      syncing: { text: 'Syncing…', dot: 'is-saving', line: 'Loading your projects…' },
      synced: { text: 'All changes saved', dot: 'is-synced', line: 'Synced to your account.' },
      error: { text: 'Sync failed', dot: 'is-error', line: 'Could not reach the server — changes are kept on this device.' },
      offline: { text: 'Offline', dot: '', line: 'Offline — changes will sync when the connection returns.' }
    };
    const info = map[status] || map['signed-out'];

    if (els.syncText) els.syncText.textContent = info.text;
    if (els.syncDot) els.syncDot.className = 'dot ' + info.dot;
    if (els.syncIndicator) els.syncIndicator.classList.toggle('hidden', !AUTH.user);
    if (els.cloudStatusLine) els.cloudStatusLine.textContent = info.line;
    setText('sidebar-sync', info.text);
    setText('sidebar-user-sync', AUTH.user ? info.text : 'Not signed in');
    setText('profile-sync-text', info.text);
    const chip = $('workspace-saved-chip');
    if (chip) {
      chip.className = 'chip ' + (status === 'error' ? 'rose' : status === 'saving' || status === 'syncing' ? 'amber' : 'gray');
      chip.innerHTML = '';
      chip.appendChild(el('span', 'dot ' + (status === 'error' ? 'rose' : status === 'saving' || status === 'syncing' ? 'amber' : 'green')));
      chip.appendChild(document.createTextNode(' ' + (AUTH.user ? info.text : 'Saved on this device')));
    }
    if (els.authSyncStatus) {
      els.authSyncStatus.textContent = status === 'synced'
        ? 'All projects are saved to your account. Sign in with the same username and password on any device to see them.'
        : info.line;
    }
    renderSettingsStatus('saved');
  }

  function showAuthError(message) {
    if (!els.authError) return;
    els.authError.textContent = message || '';
    els.authError.classList.toggle('hidden', !message);
    if (message && els.authInfo) els.authInfo.classList.add('hidden');
  }

  function showAuthInfo(message) {
    if (!els.authInfo) return;
    els.authInfo.textContent = message || '';
    els.authInfo.classList.toggle('hidden', !message);
    if (message && els.authError) els.authError.classList.add('hidden');
  }

  function clearAuthMessages() {
    showAuthError('');
    showAuthInfo('');
  }

  function renderSidebarIdentity() {
    const user = AUTH.user;
    const name = (user && user.username) || 'Account';
    setText('sidebar-avatar', initials(name));
    setText('sidebar-username', user ? name : 'Account');
    setText('sidebar-user-sync', user ? (AUTH.status === 'synced' ? 'Synced' : AUTH.status === 'saving' ? 'Saving…' : 'Not synced') : 'Not signed in');
    if (els.accountInitial) els.accountInitial.textContent = initials(name);
    if (els.authAccountEmail) els.authAccountEmail.textContent = name;
    if (els.authAccountBtn) {
      els.authAccountBtn.setAttribute(
        'aria-label',
        user ? 'Open account menu for ' + initials(name) + ' ' + name : 'Open account menu'
      );
    }
    renderWorkspaceChrome();
  }

  function renderAuthUI() {
    const signedIn = Boolean(AUTH.user);
    els.authOpenBtn?.classList.toggle('hidden', signedIn);
    els.authAccountBtn?.classList.toggle('hidden', !signedIn);
    renderSidebarIdentity();
    renderAccountSurfaces();
    setSyncStatus(AUTH.status);
  }

  function showAuthGate() {
    if (!els.authGate) return;
    if (pendingClientCode || document.body.classList.contains('client-mode')) return;
    closeMobileSidebar();
    const wasHidden = els.authGate.hidden;
    els.authGate.hidden = false;
    syncBodyLock();
    if (wasHidden) animateAuthRing();
    setTimeout(() => {
      if (els.authUsername && !els.authGate.hidden) els.authUsername.focus();
    }, 80);
  }

  function hideAuthGate() {
    if (!els.authGate) return;
    els.authGate.hidden = true;
    syncBodyLock();
  }

  function setAuthMode(mode) {
    authMode = mode === 'signup' ? 'signup' : 'signin';
    const signup = authMode === 'signup';
    if (els.authGateTitle) els.authGateTitle.textContent = signup ? 'Create your account' : 'Welcome back';
    if (els.authGateSubtitle) {
      els.authGateSubtitle.textContent = signup
        ? 'One account keeps every brief, revision and question in sync.'
        : 'Sign in to keep shaping briefs, continue with Google, or use the demo account below.';
    }
    els.authConfirmWrap?.classList.toggle('hidden', !signup);
    els.authPasswordHint?.classList.toggle('hidden', !signup);
    if (els.authSubmitLabel) els.authSubmitLabel.textContent = signup ? 'Create account' : 'Sign in';
    if (els.authModeCopy) els.authModeCopy.textContent = signup ? 'Already have an account?' : 'New to BriefReady?';
    els.authTabSignup?.classList.toggle('hidden', signup);
    els.authTabSignin?.classList.toggle('hidden', !signup);
    if (els.authPassword) els.authPassword.autocomplete = signup ? 'new-password' : 'current-password';
    if (els.authConfirm) els.authConfirm.value = '';
    clearAuthMessages();
  }

  async function submitAuthForm(event) {
    event.preventDefault();
    const username = els.authUsername.value.trim();
    const password = els.authPassword.value;
    const signingUp = authMode === 'signup';

    if (signingUp && !/^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/.test(username)) {
      showAuthError('Usernames are 3–32 characters: letters, numbers, dot, dash or underscore, starting with a letter or number.');
      els.authUsername.focus();
      return;
    }
    if (!username) {
      showAuthError('Enter your username.');
      els.authUsername.focus();
      return;
    }
    if (signingUp && password.length < 8) {
      showAuthError('Password must be at least 8 characters.');
      els.authPassword.focus();
      return;
    }
    if (!password) {
      showAuthError('Enter your password.');
      els.authPassword.focus();
      return;
    }
    if (signingUp && els.authConfirm.value !== password) {
      showAuthError('Passwords do not match.');
      els.authConfirm.focus();
      return;
    }

    els.authSubmit.disabled = true;
    const original = els.authSubmitLabel.textContent;
    els.authSubmitLabel.textContent = authMode === 'signup' ? 'Creating account…' : 'Signing in…';
    clearAuthMessages();

    try {
      const data = await apiRequest(authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, remember: Boolean(els.authRemember?.checked) })
      });
      els.authPassword.value = '';
      els.authConfirm.value = '';
      await startSession(data.user);
      showToast(authMode === 'signup' ? 'Account created' : 'Welcome back, ' + (data.user?.username || username));
    } catch (err) {
      showAuthError(err.message);
    } finally {
      els.authSubmit.disabled = false;
      els.authSubmitLabel.textContent = original;
    }
  }

  async function startSession(user) {
    AUTH.user = user;
    renderAuthUI();
    hideAuthGate();
    closeAccountModal();
    setSyncStatus('syncing');
    try {
      await loadAccountData({ importLocal: true });
    } catch (err) {
      console.error('Could not load account data:', err);
      if (err.status === 401) {
        await handleSignedOut();
        showAuthError('Your session expired. Please sign in again.');
      } else {
        setSyncStatus('error');
      }
    }
  }

  async function loadAccountData({ importLocal = false } = {}) {
    if (!AUTH.user) return;
    setSyncStatus('syncing');
    const data = await apiRequest('/api/data');
    const remote = (Array.isArray(data && data.projects) ? data.projects : [])
      .filter((project) => project && typeof project === 'object')
      .map(migrateProject);
    const remoteIds = new Set(remote.map((project) => project.id));
    const local = readHistory();

    let owner = null;
    try { owner = localStorage.getItem(IMPORT_OWNER_KEY); } catch { /* ignore */ }
    const canImport = importLocal && local.length > 0 && (!owner || owner === AUTH.user.username);

    if (canImport) {
      for (const project of local) {
        if (remoteIds.has(project.id)) continue;
        await apiRequest('/api/data/project', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project })
        });
        remote.unshift(project);
        remoteIds.add(project.id);
      }
    }

    writeHistory(remote);
    try { localStorage.setItem(IMPORT_OWNER_KEY, AUTH.user.username); } catch { /* ignore */ }
    renderHistory();
    setSyncStatus('synced');
    loadShares().catch((err) => console.error('Share list failed:', err));

    const activeId = data && data.settings && data.settings.activeProjectClientId;
    const target = (activeId && remote.find((project) => project.id === activeId))
      || remote[0]
      || null;
    const guestClientView = document.body.classList.contains('client-mode') && !CLIENT_VIEW.fromWorkspace;
    if (target && !state.isAnalysing && state.activeId !== target.id && !guestClientView) {
      loadSavedProject(target, { silent: true });
    }
    renderSettingsAccount();
  }

  async function cloudUpsertProject(entry) {
    if (!AUTH.user) return false;
    await apiRequest('/api/data/project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: entry })
    });
    return true;
  }

  async function cloudDeleteProject(clientId) {
    if (!AUTH.user) return;
    await apiRequest('/api/data/project/' + encodeURIComponent(clientId), { method: 'DELETE' });
  }

  async function cloudDeleteAllProjects() {
    if (!AUTH.user) return;
    await apiRequest('/api/data/projects', { method: 'DELETE' });
  }

  async function syncUserSettings() {
    if (!AUTH.user) return;
    await apiRequest('/api/data/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        settings: {
          activeProjectClientId: state.activeId,
          activeRevIndex: Number.isInteger(state.activeRevIdx) ? state.activeRevIdx : -1,
          mode: state.mode === 'revision' ? 'revision' : 'standard',
          meta: collectMetaHints(),
          preferences: preferences
        }
      })
    });
    setSyncStatus('synced');
  }

  function scheduleCloudSync() {
    if (!AUTH.user) return;
    if (!workspaceAutoSave) return;
    setSyncStatus('saving');
    clearTimeout(AUTH.syncTimer);
    AUTH.syncTimer = setTimeout(async () => {
      if (!AUTH.user) return;
      if (!state.rawText.trim() && !state.activeId) return;
      try {
        await cloudUpsertProject(buildProjectEntry());
        await syncUserSettings();
        setSyncStatus('synced');
      } catch (err) {
        console.error('Sync failed:', err);
        if (err.status === 401) await handleSignedOut();
        else setSyncStatus('error');
      }
    }, 650);
  }

  async function syncFromCloud() {
    if (!AUTH.user) return;
    await loadAccountData({ importLocal: false });
  }

  async function handleSignedOut() {
    AUTH.user = null;
    clearTimeout(AUTH.syncTimer);
    clearTimeout(AUTH.settingsTimer);
    SHARE.list = [];
    SHARE.current = null;
    memoryHistory = [];
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(IMPORT_OWNER_KEY);
    } catch { /* ignore */ }
    state.activeId = null;
    updateRevisionAvailability();
    resetWorkspace();
    renderHistory();
    renderAppSurface();
    renderAuthUI();
    setSyncStatus('signed-out');
    closeAccountModal();
    showAuthGate();
  }

  async function initAccounts() {
    const params = new URLSearchParams(location.search);
    let oauthError = params.get('authError') || '';
    const googleDone = params.get('auth') === 'google';
    const rootCode = params.get('code') || '';
    if (!oauthError && params.get('error')) {
      oauthError = params.get('error_description') || params.get('error') || 'Google sign-in failed.';
    }
    const rawHash = location.hash.startsWith('#') ? location.hash.slice(1) : '';
    if (!oauthError && rawHash.startsWith('error=')) {
      const hashParams = new URLSearchParams(rawHash);
      oauthError = hashParams.get('error_description') || hashParams.get('error') || 'Google sign-in failed.';
    }
    if (oauthError || googleDone || rootCode) {
      ['authError', 'auth', 'code', 'error', 'error_description', 'error_code', 'sb'].forEach((key) => params.delete(key));
      const query = params.toString();
      const cleanHash = rawHash.startsWith('error=') ? '' : location.hash;
      history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + cleanHash);
    }
    if (rootCode) {
      try {
        await apiRequest('/api/auth/google/exchange', { method: 'POST', body: JSON.stringify({ code: rootCode }) });
      } catch (err) {
        oauthError = oauthError || (err && err.message) || 'Google sign-in could not be completed. Please try again.';
      }
    }
    try {
      const data = await apiRequest('/api/auth/session');
      if (data && data.user) {
        await startSession(data.user);
        if (googleDone) showToast('Signed in with Google');
      } else {
        renderAuthUI();
        setSyncStatus('signed-out');
        showAuthGate();
        if (oauthError) showAuthError(oauthError);
      }
    } catch (err) {
      console.error('Session check failed:', err);
      renderAuthUI();
      setSyncStatus('offline');
      // Don't force the login gate on a transient session/network error —
      // only when an explicit auth error needs explaining.
      if (oauthError) {
        showAuthGate();
        showAuthError(oauthError);
      }
    }
  }

  /* ---------- Clarity ---------------------------------------------------- */

  function clarityMetrics() {
    const confirmed = state.confirmed.length;
    const unclear = state.unclear.length;
    const missing = state.missing.length;
    const checklist = state.checklist.length;
    const done = state.checklist.filter((item) => item.done).length;

    const known = confirmed + unclear + missing;
    const scope = known ? Math.round((confirmed / known) * 100) : 0;
    const ambiguity = confirmed + unclear
      ? Math.round((confirmed / (confirmed + unclear)) * 100)
      : 0;
    const completenessBase = confirmed + checklist + missing;
    const completeness = completenessBase
      ? Math.round(((confirmed + done) / completenessBase) * 100)
      : 0;
    const risksBase = confirmed + missing + checklist;
    const risks = risksBase
      ? Math.round(((confirmed + checklist - missing) / risksBase) * 100)
      : 0;

    return {
      scope: clamp(scope, 0, 100),
      ambiguity: clamp(ambiguity, 0, 100),
      completeness: clamp(completeness, 0, 100),
      risks: clamp(risks, 0, 100)
    };
  }

  function computeExplainableClarity() {
    const hasActive = Boolean(state.activeId || state.confirmed.length || state.unclear.length || state.missing.length);
    if (!hasActive) {
      return {
        pct: 0,
        raw: 0,
        active: false,
        band: 'Low clarity — high ambiguity',
        badgeShort: 'Low clarity',
        desc: 'Enter a request to evaluate scope clarity.',
        factors: [
          { key: 'base', label: 'Baseline structure', detail: 'Starts at 26', tone: 'is-base', pts: 0, display: '0' },
          { key: 'confirmed', label: 'Confirmed requirements', detail: '0 × +6', tone: 'is-pos', pts: 0, display: '+0' },
          { key: 'deliverables', label: 'Deliverables & checklist', detail: '0 × +3 · 0 done', tone: 'is-pos', pts: 0, display: '+0' },
          { key: 'resolved', label: 'Resolved gaps', detail: '0 × +4', tone: 'is-pos', pts: 0, display: '+0' },
          { key: 'unclear', label: 'Unclear wording', detail: '0 × −4', tone: 'is-neg', pts: 0, display: '−0' },
          { key: 'missing', label: 'Missing decisions', detail: '0 × −3', tone: 'is-neg', pts: 0, display: '−0' },
          { key: 'questions', label: 'Open client questions', detail: '0 beyond 2 × −2', tone: 'is-neg', pts: 0, display: '−0' }
        ],
        chips: []
      };
    }

    const confirmedPts = Math.min(36, state.confirmed.length * 6);
    const deliverablePts = Math.min(24, state.checklist.length * 3);
    const doneCount = state.checklist.filter((item) => item.done).length;
    const donePts = Math.min(10, doneCount * 2);
    const resolvedPts = Math.min(16, state.resolvedCount * 4);
    const unclearPenalty = Math.min(20, state.unclear.length * 4);
    const missingPenalty = Math.min(24, state.missing.length * 3);
    const extraQuestions = Math.max(0, state.questions.length - 2);
    const questionPenalty = Math.min(10, extraQuestions * 2);

    const raw = 26 + confirmedPts + deliverablePts + donePts + resolvedPts - unclearPenalty - missingPenalty - questionPenalty;
    const value = clamp(Math.round(raw), 5, 100);

    let band = 'Low clarity — high ambiguity';
    let badgeShort = 'Low clarity';
    if (value >= 70) {
      band = 'High clarity — ready for scope lock';
      badgeShort = 'Good';
    } else if (value >= 40) {
      band = 'Moderate clarity — key gaps remaining';
      badgeShort = 'Fair';
    } else {
      badgeShort = 'Low';
    }

    const factors = [
      { key: 'base', label: 'Baseline structure', detail: 'Starts at 26', tone: 'is-base', pts: 26, display: '26' },
      { key: 'confirmed', label: 'Confirmed requirements', detail: state.confirmed.length + ' × +6', tone: 'is-pos', pts: confirmedPts, display: '+' + confirmedPts },
      { key: 'deliverables', label: 'Deliverables & checklist', detail: state.checklist.length + ' × +3 · ' + doneCount + ' done × +2', tone: 'is-pos', pts: deliverablePts + donePts, display: '+' + (deliverablePts + donePts) },
      { key: 'resolved', label: 'Resolved gaps', detail: state.resolvedCount + ' × +4', tone: 'is-pos', pts: resolvedPts, display: '+' + resolvedPts },
      { key: 'unclear', label: 'Unclear wording', detail: state.unclear.length + ' × −4', tone: 'is-neg', pts: -unclearPenalty, display: '−' + unclearPenalty },
      { key: 'missing', label: 'Missing decisions', detail: state.missing.length + ' × −3', tone: 'is-neg', pts: -missingPenalty, display: '−' + missingPenalty },
      { key: 'questions', label: 'Open client questions', detail: extraQuestions + ' beyond 2 × −2', tone: 'is-neg', pts: -questionPenalty, display: '−' + questionPenalty }
    ];

    const chips = [
      { label: '+' + confirmedPts + ' confirmed', cls: 'chip green' },
      { label: '+' + (deliverablePts + donePts) + ' deliverables', cls: 'chip blue' }
    ];
    if (resolvedPts > 0) chips.push({ label: '+' + resolvedPts + ' resolved', cls: 'chip sky' });
    if (unclearPenalty > 0) chips.push({ label: '-' + unclearPenalty + ' unclear', cls: 'chip amber' });
    if (missingPenalty > 0) chips.push({ label: '-' + missingPenalty + ' missing', cls: 'chip rose' });

    return {
      pct: value,
      raw,
      active: true,
      band,
      badgeShort,
      desc: band.charAt(0).toUpperCase() + band.slice(1),
      factors,
      chips
    };
  }

  function recalculateClarity() {
    const info = computeExplainableClarity();
    state.clarityPct = info.pct;
    updateClarityUI(info);
  }

  function syncClarityNumber(target, empty) {
    const card = els.clarityScoreNumber ? els.clarityScoreNumber.closest('.ws-clarity') : null;
    const finish = (shown) => {
      clarityShown = shown;
      if (els.clarityScoreNumber) els.clarityScoreNumber.textContent = String(shown);
      if (els.clarityBar) els.clarityBar.style.width = (empty ? 0 : target) + '%';
      if (card) {
        card.style.setProperty('--clarity-pct', String(empty ? 0 : shown));
        card.classList.remove('is-counting');
      }
      if (els.clarityScoreNumber) els.clarityScoreNumber.classList.remove('is-bumping');
    };
    if (empty) {
      cancelAnimationFrame(clarityAnimFrame);
      clarityAnimTarget = null;
      finish(0);
      return;
    }
    if (clarityAnimTarget === target && clarityAnimFrame) return;
    const reduce = !preferences.motion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduce || clarityShown === target) {
      cancelAnimationFrame(clarityAnimFrame);
      clarityAnimTarget = null;
      clarityAnimFrame = 0;
      finish(target);
      return;
    }
    cancelAnimationFrame(clarityAnimFrame);
    clarityAnimTarget = target;
    const from = clarityShown;
    const delta = target - from;
    const duration = Math.min(1100, 480 + Math.abs(delta) * 16);
    const startedAt = performance.now();
    if (card) card.classList.add('is-counting');
    if (els.clarityScoreNumber) els.clarityScoreNumber.classList.add('is-bumping');
    const tick = (now) => {
      const t = clamp((now - startedAt) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const shown = Math.round(from + delta * eased);
      clarityShown = shown;
      if (els.clarityScoreNumber) els.clarityScoreNumber.textContent = String(shown);
      if (els.clarityBar) els.clarityBar.style.width = shown + '%';
      if (card) card.style.setProperty('--clarity-pct', String(shown));
      if (t < 1) {
        clarityAnimFrame = requestAnimationFrame(tick);
        return;
      }
      clarityAnimFrame = 0;
      clarityAnimTarget = null;
      finish(target);
    };
    clarityAnimFrame = requestAnimationFrame(tick);
  }

  function updateClarityUI(infoArg) {
    const info = infoArg || computeExplainableClarity();
    const value = pct(state.clarityPct);
    const empty = !state.activeId && state.confirmed.length === 0 && state.missing.length === 0 && !state.rawText.trim();
    const clarityCard = els.clarityScoreNumber ? els.clarityScoreNumber.closest('.ws-clarity') : null;
    if (clarityCard) {
      const band = empty ? 'empty' : value >= 70 ? 'high' : value >= 40 ? 'medium' : 'low';
      clarityCard.dataset.band = band;
      clarityCard.classList.toggle('is-band-high', band === 'high');
      clarityCard.classList.toggle('is-band-medium', band === 'medium');
      clarityCard.classList.toggle('is-band-low', band === 'low');
    }

    syncClarityNumber(empty ? 0 : value, empty);
    if (els.clarityBandDesc) els.clarityBandDesc.textContent = empty ? info.desc : info.desc;

    if (els.clarityScoreLabel) {
      els.clarityScoreLabel.textContent = empty ? 'Not scored' : info.badgeShort;
      els.clarityScoreLabel.className = 'chip ' + (empty ? 'gray' : value >= 70 ? 'green' : value >= 40 ? 'amber' : 'rose');
    }

    const metrics = clarityMetrics();
    const writeTile = (node, bar, amount) => {
      if (node) node.textContent = amount + '%';
      if (bar) bar.style.width = amount + '%';
    };
    writeTile(els.tileScope, els.tileScopeBar, empty ? 0 : metrics.scope);
    writeTile(els.tileAmbiguity, els.tileAmbiguityBar, empty ? 0 : metrics.ambiguity);
    writeTile(els.tileCompleteness, els.tileCompletenessBar, empty ? 0 : metrics.completeness);
    writeTile(els.tileRisks, els.tileRisksBar, empty ? 0 : metrics.risks);

    if (els.resetClarityBtn) {
      els.resetClarityBtn.classList.toggle('hidden', empty || value === pct(state.aiClarityPct));
    }

    if (els.clarityBreakdown) {
      const active = Boolean(info.active);
      const total = active ? value : 0;
      const frag = document.createDocumentFragment();

      const head = el('div', 'cb-head');
      head.appendChild(el('span', 'cb-title', 'What shapes this score'));
      head.appendChild(el('span', 'cb-total', total + ' / 100'));
      frag.appendChild(head);

      const rows = el('ul', 'cb-rows');
      (info.factors || []).forEach((factor) => {
        const row = el('li', 'cb-row ' + factor.tone + (active && factor.pts !== 0 ? ' is-live' : ''));
        row.dataset.factor = factor.key;
        row.appendChild(el('span', 'cb-label', factor.label));
        row.appendChild(el('span', 'cb-detail', factor.detail));
        row.appendChild(el('b', 'cb-pts', factor.display));
        rows.appendChild(row);
      });
      frag.appendChild(rows);

      let footText = 'Add a request to activate these factors.';
      if (active) {
        if (info.raw === value) {
          footText = 'Sum of factors = ' + value + ' / 100.';
        } else if (info.pct === value) {
          footText = 'Raw sum ' + info.raw + ' → clamped to ' + value + ' / 100.';
        } else {
          footText = 'AI-assessed score ' + value + ' / 100 · live factor estimate ' + info.pct + ' / 100. Edit any section to recalculate from factors.';
        }
      }
      const footNode = el('p', 'cb-foot', footText);
      if (info.raw !== value && info.pct === value) footNode.title = 'Factor sum ' + info.raw + ' clamped to ' + value + ' / 100';
      frag.appendChild(footNode);
      els.clarityBreakdown.innerHTML = '';
      els.clarityBreakdown.appendChild(frag);
    }

    if (els.clarityUpdated) {
      els.clarityUpdated.textContent = empty
        ? 'Not analysed yet'
        : state.isAnalysing ? 'Analysing…' : 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    const delta = $('ws-score-delta');
    if (delta) {
      const v1Brief = state.revisions[0] && state.revisions[0].brief;
      const base = v1Brief && Number.isFinite(Number(v1Brief.clarityPct))
        ? Number(v1Brief.clarityPct)
        : (Number(state.aiClarityPct) || 0);
      const diff = empty ? 0 : Math.round(value - base);
      delta.textContent = (diff < 0 ? '▼ ' + diff : '▲ +' + diff) + '% from v1';
      delta.classList.toggle('is-negative', diff < 0);
      delta.classList.toggle('is-neutral', diff === 0);
    }
  }

  function setClarityBreakdownOpen(open) {
    const btn = $('clarity-breakdown-btn');
    const panel = els.clarityBreakdown || $('clarity-breakdown');
    if (!btn || !panel) return;
    const next = Boolean(open);
    panel.hidden = !next;
    panel.classList.toggle('is-open', next);
    btn.setAttribute('aria-expanded', String(next));
    btn.classList.toggle('is-open', next);
    const card = btn.closest('.ws-clarity');
    if (card) card.classList.toggle('is-breakdown-open', next);
  }

  function updateFollowUpButtons() {
    const active = state.mode === 'revision' && Boolean(state.activeId);
    document.querySelectorAll('[data-ws-action="followup"]').forEach((button) => {
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function enterFollowUpMode(options = {}) {
    if (state.isAnalysing) {
      showToast('Wait for the current analysis to finish');
      return false;
    }
    if (!state.activeId) {
      showToast('Analyse or open a brief first, then add a follow-up');
      const card = $('request-card');
      if (currentView === 'workspace' && preferences.motion) card?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      els.requestInput?.focus({ preventScroll: true });
      return false;
    }
    if (currentView !== 'workspace') showView('workspace');
    if (state.revisions.length && state.activeRevIdx !== state.revisions.length - 1) {
      switchRevision(state.revisions.length - 1, { silent: true, noSave: true });
    }
    if (state.mode !== 'revision') setMode('revision');
    updateFollowUpButtons();
    const card = $('request-card');
    if (currentView === 'workspace') {
      card?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
    }
    setTimeout(() => els.requestInput?.focus({ preventScroll: true }), 120);
    if (!options.silent) showToast('Follow-up mode — paste the client’s latest update');
    return true;
  }

  function setMode(nextMode) {
    if (nextMode === 'revision' && !state.activeId) return;
    const previous = state.mode;
    state.mode = nextMode;
    const isRev = nextMode === 'revision';

    if (els.modeStandardBtn) {
      els.modeStandardBtn.classList.toggle('is-active', !isRev);
      els.modeStandardBtn.setAttribute('aria-pressed', String(!isRev));
    }
    if (els.modeRevisionBtn) {
      els.modeRevisionBtn.classList.toggle('is-active', isRev);
      els.modeRevisionBtn.classList.toggle('is-revision', isRev);
      els.modeRevisionBtn.setAttribute('aria-pressed', String(isRev));
    }

    const hint = $('mode-hint');
    if (hint) hint.classList.toggle('hidden', !isRev);
    if (els.inputHeading) els.inputHeading.textContent = isRev ? 'Follow-up / Revision' : 'Raw Client Request';
    if (els.requestInput) {
      els.requestInput.placeholder = isRev
        ? "Paste the client's latest update or scope change…"
        : 'Project idea or request…';
    }
    if (els.analyseLabel) {
      els.analyseLabel.textContent = isRev ? 'Analyse Revision' : 'Analyse & Update';
    }

    if (isRev && previous !== 'revision') {
      if (els.requestInput.value.trim() === state.rawText.trim()) els.requestInput.value = '';
      updateCharCount();
      setError('');
      els.requestInput.focus();
    } else if (!isRev && previous === 'revision') {
      if (!els.requestInput.value.trim() && state.rawText) els.requestInput.value = state.rawText;
      updateCharCount();
      setError('');
    }
    updateFollowUpButtons();
    updateVersionBackButton();
  }

  function applyBriefToState(rawText, rawBrief, options = {}) {
    const brief = normBrief(rawBrief);
    const previousId = state.activeId;
    const targetId = 'proj_' + Date.now();
    state.activeId = options.id || state.activeId || targetId;
    state.rawText = rawText;
    state.title = options.title || (els.metaTitle && els.metaTitle.value.trim()) || deriveProjectTitle(rawText, brief.domain);
    state.status = options.status || 'Draft';
    state.provider = options.provider || null;
    state.modelUsed = options.modelUsed || null;
    state.domain = brief.domain || 'General Website';
    const projectChanged = !previousId || options.id !== previousId;
    if ('fallbackUsed' in options) state.fallbackUsed = Boolean(options.fallbackUsed);
    else if (projectChanged) state.fallbackUsed = false;
    if ('clientReview' in options) state.clientReview = normClientReview(options.clientReview);
    else if (projectChanged) state.clientReview = normClientReview(null);
    // Client responses are strictly scoped to the brief that produced them.
    if (state.clientReview.clientId && state.clientReview.clientId !== state.activeId) {
      state.clientReview = normClientReview(null);
    } else if (hasClientResponses(state.clientReview) || state.clientReview.updatedAt) {
      state.clientReview = { ...state.clientReview, clientId: state.activeId };
    }
    if ('guardrail' in options) state.guardrail = normGuardrail(options.guardrail);
    else if (projectChanged) state.guardrail = normGuardrail(null);
    if ('preset' in options) state.scopePreset = normPresetKey(options.preset);
    else if (projectChanged) state.scopePreset = null;
    state.aiClarityPct = Number.isFinite(Number(options.aiClarityPct)) ? Number(options.aiClarityPct) : (Number(brief.clarityPct) || 0);
    state.clarityPct = Number(brief.clarityPct) || 0;
    state.resolvedCount = Number(options.resolvedCount) || 0;
    state.confirmed = brief.confirmed.slice();
    state.unclear = brief.unclear.slice();
    state.missing = brief.missing.slice();
    state.quotes = brief.quotes.slice();
    state.checklist = brief.checklist.map((item) => ({ text: item.text, done: Boolean(item.done) }));
    state.questions = brief.questions.slice();
    state.revisionSummary = options.revisionSummary || null;
    if (options.scope) state.scope = normScope(options.scope);
    else if (!previousId || options.id !== previousId) state.scope = normScope(null);
    if ('approvedShareToken' in options) state.approvedShareToken = options.approvedShareToken || null;
    else if (!previousId || options.id !== previousId) state.approvedShareToken = null;
    if (Array.isArray(options.revisions) && options.revisions.length) {
      state.revisions = options.revisions;
    } else if (state.revisions.length === 0) {
      state.revisions = [{
        version: 'v1',
        savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        brief: currentBriefObject(),
        aiClarityPct: Number(brief.clarityPct) || 0,
        revisionSummary: null
      }];
    }
    if (!Array.isArray(options.revisions) || !options.revisions.length) {
      state.diffFrom = null;
      state.diffTo = 'current';
    }
    const requestedRev = Number(options.activeRevIdx);
    state.activeRevIdx = Number.isInteger(requestedRev) && requestedRev >= 0 && requestedRev < state.revisions.length
      ? requestedRev
      : state.revisions.length - 1;
    state.undoStack = [];
    state.redoStack = [];
    updateUndoRedoButtons();

    updateRevisionAvailability();
    els.activeToolbar?.classList.remove('hidden');
    els.outputGrid?.classList.remove('hidden');
    els.emptyState?.classList.add('hidden');

    if (els.activeProjectTitle) els.activeProjectTitle.value = state.title;
    if (els.activeProjectStatus) els.activeProjectStatus.value = state.status;
    if (els.footerStatusBadge) {
      els.footerStatusBadge.textContent = state.status;
      els.footerStatusBadge.className = 'status-pill ' + statusTone(state.status);
    }
    if (els.detectedTypeBadge) els.detectedTypeBadge.textContent = state.domain;
    if (els.heroDomainBadge) els.heroDomainBadge.textContent = state.domain;
    if (els.activeVersionPill) {
      const rev = state.revisions.length
        ? state.revisions[state.activeRevIdx >= 0 ? state.activeRevIdx : state.revisions.length - 1]
        : null;
      els.activeVersionPill.textContent = (rev && rev.version) || 'v1';
    }

    updateClarityUI(computeExplainableClarity());
    renderRevisionSummary();
    renderRevisionPills();
    renderAll();
  }

  function statusTone(status) {
    if (status === 'Client Approved') return 'green';
    if (status === 'Questions Sent') return 'amber';
    if (status === 'Revised') return 'purple';
    if (status === 'Archived') return 'gray';
    return 'blue';
  }

  function switchRevision(idx, options = {}) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= state.revisions.length) return false;
    if (state.isAnalysing) {
      showToast('Wait for the current analysis to finish');
      renderWorkspaceChrome();
      return false;
    }
    if (idx === state.activeRevIdx) {
      renderRevisionPills();
      renderWorkspaceChrome();
      return true;
    }
    // Keep any edits made while viewing the current version before switching.
    if (Number.isInteger(state.activeRevIdx) && state.activeRevIdx >= 0 && state.activeRevIdx < state.revisions.length) {
      syncActiveRevisionSnapshot();
    }
    const target = state.revisions[idx];
    if (!target || !target.brief) return false;
    const brief = normBrief(target.brief);
    state.activeRevIdx = idx;
    state.confirmed = brief.confirmed.slice();
    state.unclear = brief.unclear.slice();
    state.missing = brief.missing.slice();
    state.quotes = brief.quotes.slice();
    state.checklist = brief.checklist.map((item) => ({ ...item }));
    state.questions = brief.questions.slice();
    state.clarityPct = brief.clarityPct;
    state.aiClarityPct = Number.isFinite(Number(target.aiClarityPct)) ? Number(target.aiClarityPct) : (Number(brief.clarityPct) || 0);
    state.revisionSummary = target.revisionSummary || null;
    state.undoStack = [];
    state.redoStack = [];
    updateUndoRedoButtons();
    updateClarityUI(computeExplainableClarity());
    renderRevisionSummary();
    renderRevisionPills();
    renderAll();
    if (state.activeId && !options.noSave) saveCurrentProject();
    if (!options.silent) showToast('Viewing ' + (target.version || 'revision'));
    return true;
  }

  function renderRevisionPills() {
    if (!els.revisionPills) return;
    els.revisionPills.innerHTML = '';
    if (state.revisions.length === 0) {
      els.revisionPills.appendChild(el('span', 'label', 'No revisions yet'));
      return;
    }

    els.revisionPills.appendChild(el('span', 'label', 'Versions'));
    state.revisions.forEach((rev, idx) => {
      const active = idx === state.activeRevIdx;
      const button = el('button', 'revision-pill' + (active ? ' is-active' : ''), rev.version || 'v' + (idx + 1));
      button.type = 'button';
      button.title = 'View ' + (rev.version || 'revision') + (rev.savedAt ? ' · saved ' + rev.savedAt : '');
      button.setAttribute('aria-pressed', String(active));
      button.addEventListener('click', () => switchRevision(idx));
      els.revisionPills.appendChild(button);
    });
  }

  function renderRevisionSummary() {
    const summary = state.revisionSummary;
    if (!summary) {
      els.revisionSummaryPanel?.classList.add('hidden');
      return;
    }
    els.revisionSummaryPanel?.classList.remove('hidden');
    if (els.revisionClarityBadge) {
      els.revisionClarityBadge.textContent = 'Revised clarity ' + (summary.revisedClarityPct || state.clarityPct) + '/100';
    }

    const fill = (node, items, emptyText) => {
      if (!node) return;
      node.innerHTML = '';
      const list = items && items.length ? items : [emptyText];
      list.forEach((text) => node.appendChild(el('li', '', text)));
    };

    fill(els.revCreepList, [].concat(summary.scopeCreepFlags || [], summary.addedOrChanged || []), 'No scope creep flags.');
    fill(els.revUnchangedList, summary.unchanged, 'Core scope preserved.');
    fill(els.revImpactList, summary.impactNotes, 'No major timeline impact noted.');
  }

  function loadSavedProject(project, options = {}) {
    if (state.isAnalysing) return;
    const migrated = migrateProject(project);
    setClarityBreakdownOpen(false);
    if (els.requestInput) els.requestInput.value = migrated.rawText;
    updateCharCount();
    setError('');
    setMode('standard');
    applyMetaHints(migrated.meta);
    exitClientMode(document.body.classList.contains('client-mode'));
    state.revisions = migrated.revisions;
    state.provider = migrated.provider || null;
    state.modelUsed = migrated.modelUsed || null;
    state.fallbackUsed = migrated.fallbackUsed;
    state.diffFrom = null;
    state.diffTo = 'current';
    state.analysisNotice = migrated.modelUsed
      ? (migrated.fallbackUsed
          ? { tone: 'amber', label: 'Fallback model used', text: 'Saved with fallback model ' + migrated.modelUsed + '.' }
          : { tone: 'blue', label: 'Analysed with ' + migrated.modelUsed, text: '' })
      : null;
    applyBriefToState(migrated.rawText, migrated.brief, {
      id: migrated.id,
      title: migrated.title,
      status: migrated.status,
      aiClarityPct: migrated.aiClarityPct,
      resolvedCount: migrated.resolvedCount,
      revisions: migrated.revisions,
      activeRevIdx: migrated.activeRevIdx,
      revisionSummary: migrated.revisionSummary,
      provider: migrated.provider,
      modelUsed: migrated.modelUsed,
      fallbackUsed: migrated.fallbackUsed,
      approvedShareToken: migrated.approvedShareToken,
      preset: migrated.preset,
      guardrail: migrated.guardrail,
      clientReview: migrated.clientReview,
      scope: migrated.scope
    });
    renderAnalysisNotice();
    renderHistory();
    if (!options.silent) showToast('Opened: ' + migrated.title);
    // Pull the account's latest approval links so this brief shows its own portal state.
    refreshSharesForActiveBrief();
  }

  /* ---------- Saved briefs list ----------------------------------------- */

  function projectThumbTone(project, index) {
    const lower = String(project.title || '').toLowerCase();
    if (/coffee|bloom|cafe|roast/.test(lower)) return 'coffee';
    if (/fitness|gym|atl|workout/.test(lower)) return 'purple';
    if (/green|leaf|retreat|plant|garden/.test(lower)) return 'green';
    if (/nova|studio|rebrand|brand/.test(lower)) return 'orange';
    if (/finedge|dashboard|fin|bank|pay/.test(lower)) return 'blue';
    const tones = ['purple', 'green', 'orange', 'blue', 'coffee'];
    let hash = 0;
    const seed = String(project.id || project.title || '') + '|' + index;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return tones[hash % tones.length];
  }

  function projectThumbLetter(project) {
    const words = String(project.title || '').trim().split(/\s+/).filter(Boolean);
    return (words[0] || 'B').charAt(0).toUpperCase();
  }

  function renderHistory() {
    if (!els.historyList) return;
    const all = readHistory();
    const query = (els.historySearch?.value || '').trim().toLowerCase();
    const status = els.historyStatusFilter?.value || 'all';

    const filtered = all.filter((project) => {
      if (!matchesStatus(project, status)) return false;
      if (!query) return true;
      return (
        String(project.title || '').toLowerCase().includes(query) ||
        String(project.domain || '').toLowerCase().includes(query) ||
        String(project.rawText || '').toLowerCase().includes(query)
      );
    });

    setText('history-count', all.length);
    els.historyList.innerHTML = '';

    if (filtered.length === 0) {
      els.historyList.appendChild(el('p', 'empty-row', all.length === 0
        ? 'No saved briefs yet. Analyse a request and it appears here.'
        : 'No briefs match this filter.'));
      return;
    }

    filtered.forEach((project, index) => {
      const active = project.id === state.activeId;
      const tone = projectThumbTone(project, index);
      const card = el('article', 'ws-proj-card' + (active ? ' is-active' : ''));

      const open = el('button', 'ws-proj-open');
      open.type = 'button';
      open.setAttribute('aria-label', 'Open ' + (project.title || 'brief'));

      const thumb = el('div', 'ws-proj-thumb ws-thumb-' + tone);
      if (tone === 'purple' || tone === 'orange') {
        thumb.appendChild(el('span', 'ws-proj-thumb-letter', projectThumbLetter(project)));
      } else if (tone === 'blue') {
        thumb.appendChild(el('span', 'ws-proj-thumb-geo', ''));
      } else if (tone === 'green') {
        thumb.appendChild(el('span', 'ws-proj-thumb-leaf', ''));
      } else {
        thumb.appendChild(el('span', 'ws-proj-thumb-cup', ''));
      }
      open.appendChild(thumb);

      const body = el('div', 'ws-proj-body');
      const top = el('div', 'ws-proj-row');
      top.appendChild(el('strong', 'ws-proj-title', project.title || 'Untitled brief'));
      top.appendChild(el('span', 'ws-proj-ver', projectVersion(project)));
      body.appendChild(top);

      const pctVal = pct(project.clarityPct);
      const progress = el('div', 'ws-proj-progress');
      const meter = el('span', 'meter');
      const fill = el('span', 'ws-proj-fill ws-fill-' + tone);
      fill.style.width = Math.max(4, pctVal) + '%';
      meter.appendChild(fill);
      progress.appendChild(meter);
      progress.appendChild(el('b', 'ws-proj-pct', pctVal + '%'));
      body.appendChild(progress);
      body.appendChild(el('span', 'ws-proj-edited', 'Edited ' + (project.updatedAt ? timeAgo(project.updatedAt) : 'recently')));

      open.appendChild(body);
      open.addEventListener('click', () => loadSavedProject(project));
      card.appendChild(open);

      const actions = el('div', 'ws-proj-actions');
      const more = el('button', 'ws-proj-more', '⋯');
      more.type = 'button';
      more.title = 'Project actions';
      more.setAttribute('aria-label', 'Actions for ' + (project.title || 'brief'));
      const pop = el('div', 'ws-proj-pop hidden');
      const openBtn = el('button', '', 'Open brief');
      openBtn.type = 'button';
      openBtn.addEventListener('click', (event) => { event.stopPropagation(); pop.classList.add('hidden'); loadSavedProject(project); });
      const delBtn = el('button', '', 'Delete brief');
      delBtn.type = 'button';
      delBtn.addEventListener('click', (event) => { event.stopPropagation(); pop.classList.add('hidden'); removeProject(project.id); });
      pop.appendChild(openBtn);
      pop.appendChild(delBtn);
      more.addEventListener('click', (event) => {
        event.stopPropagation();
        document.querySelectorAll('.ws-proj-pop').forEach((node) => { if (node !== pop) node.classList.add('hidden'); });
        pop.classList.toggle('hidden');
      });
      actions.appendChild(more);

      const del = el('button', 'ws-proj-del history-del', '×');
      del.type = 'button';
      del.title = 'Delete saved brief';
      del.setAttribute('aria-label', 'Delete ' + (project.title || 'brief'));
      del.addEventListener('click', (event) => {
        event.stopPropagation();
        removeProject(project.id);
      });
      actions.appendChild(del);

      card.appendChild(actions);
      card.appendChild(pop);
      els.historyList.appendChild(card);
    });
  }

  function matchesStatus(project, filter) {
    if (!filter || filter === 'all') return true;
    if (filter === 'progress') return project.status === 'Draft' || project.status === 'Revised';
    if (filter === 'review') return project.status === 'Questions Sent';
    if (filter === 'handed') return project.status === 'Client Approved';
    return project.status === filter;
  }

  async function removeProject(clientId) {
    const target = savedProjects().find((project) => project.id === clientId);
    if (!target) return;
    const ok = await askConfirm({
      title: 'Delete this brief?',
      body: '“' + (target.title || 'This brief') + '” will be removed from your workspace' + (AUTH.user ? ' and every device' : '') + '. This cannot be undone.',
      okLabel: 'Delete brief'
    });
    if (!ok) return;
    const updated = savedProjects().filter((project) => project.id !== clientId);
    if (state.activeId === clientId) {
      state.activeId = null;
      state.clientReview = normClientReview(null);
      state.approvedShareToken = null;
      SHARE.current = null;
      updateRevisionAvailability();
      renderClientReviewPanel();
      renderSharePanel();
    }
    writeHistory(updated);
    renderHistory();
    if (AUTH.user) {
      cloudDeleteProject(clientId).catch((err) => {
        console.error('Delete failed:', err);
        setSyncStatus('error');
      });
    }
    showToast('Brief deleted');
  }

  /* ---------- Editable sections ----------------------------------------- */

  function addQuestionIfUnique(questionText) {
    const normalized = questionText.trim().toLowerCase();
    if (state.questions.some((item) => item.trim().toLowerCase() === normalized)) {
      showToast('That question is already open');
      return false;
    }
    pushUndo();
    state.questions.push(questionText.trim());
    recalculateClarity();
    renderAll();
    saveCurrentProject();
    showToast('Question added to the client list');
    return true;
  }

  function buildClarificationQuestion(rawItem) {
    const match = rawItem.match(/^"([^"]+)"/);
    const phrase = match ? match[1] : rawItem.split('—')[0].trim();
    return 'Could you clarify what you specifically mean by "' + phrase + '" (concrete examples, target criteria, or constraints)?';
  }

  function buildQuestionFromMissing(rawItem) {
    const cleaned = rawItem.replace(/\.$/, '').trim();
    return 'Regarding "' + cleaned + '", what decision or preference should we lock in before kickoff?';
  }

  function createEditableRow(text, onUpdate, onDelete) {
    const li = el('li', 'edit-row');
    let current = text;

    const span = el('span', 'edit-text', text);
    span.contentEditable = 'true';
    span.setAttribute('role', 'textbox');
    span.setAttribute('aria-label', 'Edit item');
    span.addEventListener('blur', () => {
      const value = span.textContent.trim();
      if (value === current) return;
      pushUndo();
      current = value;
      if (!value) {
        onDelete();
        recalculateClarity();
        saveCurrentProject();
        return;
      }
      onUpdate(value);
      recalculateClarity();
      saveCurrentProject();
    });

    const del = el('button', 'row-x', '×');
    del.type = 'button';
    del.title = 'Remove item';
    del.setAttribute('aria-label', 'Remove item');
    del.addEventListener('click', () => {
      pushUndo();
      onDelete();
      recalculateClarity();
      renderAll();
      saveCurrentProject();
    });

    li.appendChild(span);
    li.appendChild(del);
    return li;
  }

  function createGapRow(text, index, type) {
    const li = el('li', 'gap-row');
    let current = text;

    const top = el('div', 'gap-top');
    const span = el('span', 'edit-text', text);
    span.contentEditable = 'true';
    span.setAttribute('role', 'textbox');
    span.setAttribute('aria-label', 'Edit gap');
    span.addEventListener('blur', () => {
      const value = span.textContent.trim();
      if (value === current) return;
      pushUndo();
      current = value;
      if (!value) {
        state[type].splice(index, 1);
        recalculateClarity();
        renderAll();
        saveCurrentProject();
        return;
      }
      state[type][index] = value;
      recalculateClarity();
      saveCurrentProject();
    });

    const del = el('button', 'row-x', '×');
    del.type = 'button';
    del.title = 'Remove item';
    del.addEventListener('click', () => {
      pushUndo();
      state[type].splice(index, 1);
      recalculateClarity();
      renderAll();
      saveCurrentProject();
    });

    top.appendChild(span);
    if (type === 'unclear') {
      const tagText = /(budget|cost|price|timeline|soon|asap|fast|quick)/i.test(text) ? 'Missing range' : 'Vague';
      top.appendChild(el('span', 'ws-row-tag', tagText));
    }
    top.appendChild(del);
    li.appendChild(top);

    const actions = el('div', 'gap-actions');
    const ask = el('button', 'mini-btn rose', type === 'unclear' ? 'Ask client' : 'Turn into question');
    ask.type = 'button';
    ask.addEventListener('click', () => {
      const value = span.textContent.trim() || current;
      addQuestionIfUnique(type === 'unclear' ? buildClarificationQuestion(value) : buildQuestionFromMissing(value));
    });

    const resolve = el('button', 'mini-btn teal', type === 'unclear' ? 'Clarify now' : 'Record decision');
    resolve.type = 'button';

    const form = el('form', 'gap-form hidden');
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = type === 'unclear' ? 'Enter the clarified requirement…' : 'Enter decision, owner or constraint…';
    input.setAttribute('aria-label', type === 'unclear' ? 'Clarified requirement' : 'Decision');
    const save = el('button', 'mini-btn teal', 'Save');
    save.type = 'submit';
    form.appendChild(input);
    form.appendChild(save);

    resolve.addEventListener('click', () => {
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden')) input.focus();
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const answer = input.value.trim();
      if (!answer) return;
      pushUndo();
      state.confirmed.push((type === 'unclear' ? 'Clarified: ' : 'Decision: ') + answer);
      state[type].splice(index, 1);
      state.resolvedCount += 1;
      recalculateClarity();
      renderAll();
      saveCurrentProject();
      showToast('Moved to Confirmed Requirements');
    });

    actions.appendChild(ask);
    actions.appendChild(resolve);
    li.appendChild(actions);
    li.appendChild(form);
    return li;
  }

  function appendEmptyRow(listEl, text) {
    listEl.appendChild(el('li', 'empty-row', text));
  }

  function renderAll() {
    const listConfirmed = $('list-confirmed');
    const listUnclear = $('list-unclear');
    const listMissing = $('list-missing');
    const listQuotes = $('list-quotes');
    const listChecklist = $('list-checklist');
    const listQuestions = $('list-questions');
    if (!listConfirmed) return;

    listConfirmed.innerHTML = '';
    state.confirmed.forEach((item, index) => {
      listConfirmed.appendChild(createEditableRow(
        item,
        (value) => { state.confirmed[index] = value; },
        () => { state.confirmed.splice(index, 1); renderAll(); }
      ));
    });
    if (state.confirmed.length === 0) appendEmptyRow(listConfirmed, 'No confirmed requirements yet. Resolve a gap to add one.');

    listUnclear.innerHTML = '';
    state.unclear.forEach((item, index) => listUnclear.appendChild(createGapRow(item, index, 'unclear')));
    if (state.unclear.length === 0) appendEmptyRow(listUnclear, 'No unclear wording detected.');

    listMissing.innerHTML = '';
    state.missing.forEach((item, index) => listMissing.appendChild(createGapRow(item, index, 'missing')));
    if (state.missing.length === 0) appendEmptyRow(listMissing, 'No missing decisions detected.');

    listQuotes.innerHTML = '';
    state.quotes.forEach((item) => {
      listQuotes.appendChild(el('li', 'quote-row', item.startsWith('"') ? item : '"' + item + '"'));
    });
    if (state.quotes.length === 0) appendEmptyRow(listQuotes, 'No verbatim quotations captured.');

    listChecklist.innerHTML = '';
    state.checklist.forEach((item, index) => {
      const li = el('li', 'check-row' + (item.done ? ' is-done' : ''));

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(item.done);
      cb.setAttribute('aria-label', 'Mark deliverable complete: ' + item.text);
      cb.addEventListener('change', () => {
        pushUndo();
        state.checklist[index].done = cb.checked;
        recalculateClarity();
        renderAll();
        saveCurrentProject();
      });

      const span = el('span', 'check-text', item.text);
      span.contentEditable = 'true';
      span.setAttribute('role', 'textbox');
      span.setAttribute('aria-label', 'Edit deliverable');
      span.addEventListener('blur', () => {
        const value = span.textContent.trim();
        if (value === item.text) return;
        pushUndo();
        if (!value) {
          state.checklist.splice(index, 1);
          recalculateClarity();
          renderAll();
          saveCurrentProject();
          return;
        }
        state.checklist[index].text = value;
        saveCurrentProject();
      });

      const del = el('button', 'row-x', '×');
      del.type = 'button';
      del.title = 'Remove deliverable';
      del.addEventListener('click', () => {
        pushUndo();
        state.checklist.splice(index, 1);
        recalculateClarity();
        renderAll();
        saveCurrentProject();
      });

      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(del);
      listChecklist.appendChild(li);
    });
    if (state.checklist.length === 0) appendEmptyRow(listChecklist, 'No deliverables yet. Add one above.');

    listQuestions.innerHTML = '';
    state.questions.forEach((item, index) => {
      const li = el('li', 'question-row');
      li.appendChild(el('span', 'question-num', String(index + 1)));

      const span = el('span', 'edit-text', item);
      span.contentEditable = 'true';
      span.setAttribute('role', 'textbox');
      span.setAttribute('aria-label', 'Edit question');
      span.addEventListener('blur', () => {
        const value = span.textContent.trim();
        if (value === state.questions[index]) return;
        pushUndo();
        if (!value) {
          state.questions.splice(index, 1);
          recalculateClarity();
          renderAll();
          saveCurrentProject();
          return;
        }
        state.questions[index] = value;
        saveCurrentProject();
      });

      const del = el('button', 'row-x', '×');
      del.type = 'button';
      del.title = 'Remove question';
      del.addEventListener('click', () => {
        pushUndo();
        state.questions.splice(index, 1);
        recalculateClarity();
        renderAll();
        saveCurrentProject();
      });

      li.appendChild(span);
      li.appendChild(del);
      listQuestions.appendChild(li);
    });
    if (state.questions.length === 0) appendEmptyRow(listQuestions, 'No clarification questions remain.');

    const doneCount = state.checklist.filter((item) => item.done).length;
    const totalChecklist = state.checklist.length;
    setText('checklist-progress', doneCount + ' of ' + totalChecklist + ' done');
    const checklistPct = totalChecklist ? Math.round((doneCount / totalChecklist) * 100) : 0;
    const checklistBar = $('ws-checklist-bar');
    if (checklistBar) checklistBar.style.width = checklistPct + '%';
    const checklistMini = $('ws-checklist-mini');
    if (checklistMini) checklistMini.style.width = checklistPct + '%';
    setText('count-confirmed', state.confirmed.length);
    setText('count-unclear', state.unclear.length);
    setText('count-missing', state.missing.length);
    setText('count-quotes', state.quotes.length);
    setText('count-questions', state.questions.length);
    setText('ws-confirmed-noun', state.confirmed.length === 1 ? 'requirement' : 'requirements');
    setText('ws-unclear-noun', state.unclear.length === 1 ? 'flag' : 'flags');
    setText('ws-missing-noun', state.missing.length === 1 ? 'Open decision' : 'Open decisions');
    setText('ws-quotes-noun', state.quotes.length === 1 ? 'quote captured' : 'quotes captured');
    if (els.summaryStats) {
      els.summaryStats.textContent = state.confirmed.length + ' confirmed • '
        + state.missing.length + ' missing • '
        + state.questions.length + ' questions';
    }
    if (els.activeVersionPill && state.revisions.length) {
      const rev = state.revisions[state.activeRevIdx >= 0 ? state.activeRevIdx : state.revisions.length - 1];
      els.activeVersionPill.textContent = (rev && rev.version) || 'v1';
    }
    renderWorkspaceChrome();
    renderPresetKit();
    renderGuardrailPanel();
    renderClientReviewPanel();
    renderSharePanel();
  }

  /* ---------- Revision diff & guardrail helpers -------------------------- */

  function normDiffText(value) {
    return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function splitDiffTokens(text) {
    return new Set(String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter((word) => word.length > 2)
      .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word)));
  }

  function textSimilarity(a, b) {
    const A = splitDiffTokens(a);
    const B = splitDiffTokens(b);
    if (!A.size || !B.size) return 0;
    let inter = 0;
    A.forEach((token) => { if (B.has(token)) inter += 1; });
    return inter / Math.max(A.size, B.size);
  }

  function guardrailKey(kind, text) {
    return kind + '|' + normDiffText(text).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 150);
  }

  function makeDiffChange(section, status, before, after) {
    const target = status === 'resolved' ? before : after;
    return {
      key: guardrailKey(section.key, target),
      kind: section.key,
      kindLabel: section.label,
      status,
      before: before || '',
      after: after || ''
    };
  }

  function diffBriefs(fromBrief, toBrief) {
    const sections = [
      { key: 'confirmed', label: 'Confirmed Requirements' },
      { key: 'checklist', label: 'Deliverables', checklist: true },
      { key: 'unclear', label: 'Unclear Wording' },
      { key: 'missing', label: 'Missing Decisions' },
      { key: 'questions', label: 'Clarification Questions' }
    ];
    const changes = [];
    const unchanged = [];
    const listFor = (brief, section) => {
      const raw = section.checklist
        ? ((brief && brief.checklist) || []).map((item) => (item && item.text) || '')
        : ((brief && brief[section.key]) || []);
      return raw.map((text) => String(text || '').trim()).filter(Boolean).map((text) => ({ raw: text, norm: normDiffText(text) }));
    };

    sections.forEach((section) => {
      const oldList = listFor(fromBrief, section);
      const newList = listFor(toBrief, section);
      const oldUsed = new Array(oldList.length).fill(false);
      const newUsed = new Array(newList.length).fill(false);

      newList.forEach((item, ni) => {
        if (newUsed[ni]) return;
        const oi = oldList.findIndex((oldItem, index) => !oldUsed[index] && oldItem.norm === item.norm);
        if (oi >= 0) {
          oldUsed[oi] = true;
          newUsed[ni] = true;
          unchanged.push({ kind: section.key, kindLabel: section.label, text: item.raw });
        }
      });

      const pairs = [];
      oldList.forEach((oldItem, oi) => {
        if (oldUsed[oi]) return;
        newList.forEach((newItem, ni) => {
          if (newUsed[ni]) return;
          const sim = textSimilarity(oldItem.norm, newItem.norm);
          if (sim >= 0.52) pairs.push({ oi, ni, sim });
        });
      });
      pairs.sort((a, b) => b.sim - a.sim);
      pairs.forEach(({ oi, ni }) => {
        if (oldUsed[oi] || newUsed[ni]) return;
        oldUsed[oi] = true;
        newUsed[ni] = true;
        changes.push(makeDiffChange(section, 'modified', oldList[oi].raw, newList[ni].raw));
      });

      oldList.forEach((item, oi) => {
        if (!oldUsed[oi]) changes.push(makeDiffChange(section, 'resolved', item.raw, ''));
      });
      newList.forEach((item, ni) => {
        if (!newUsed[ni]) changes.push(makeDiffChange(section, 'added', '', item.raw));
      });
    });

    const rank = { added: 0, modified: 1, resolved: 2 };
    changes.sort((a, b) => rank[a.status] - rank[b.status]);
    return { changes, unchanged };
  }

  function resolvedDiffFrom(revisions, guardrail) {
    const len = Array.isArray(revisions) ? revisions.length : 0;
    if (!len) return -1;
    if (guardrail && Number.isInteger(guardrail.from) && guardrail.from >= 0 && guardrail.from < len) return guardrail.from;
    return Math.max(0, len - 2);
  }

  function matchesCreepFlag(change, summary) {
    const flags = summary && Array.isArray(summary.scopeCreepFlags) ? summary.scopeCreepFlags : [];
    if (!flags.length) return false;
    const text = normDiffText(change.status === 'modified' ? change.after : (change.after || change.before));
    if (!text) return false;
    return flags.some((flag) => {
      const f = normDiffText(flag);
      if (!f) return false;
      if (f === text || text.includes(f) || f.includes(text)) return true;
      return textSimilarity(f, text) >= 0.6;
    });
  }

  function guardrailReport(ctx) {
    const revs = Array.isArray(ctx.revisions) ? ctx.revisions : [];
    const guard = normGuardrail(ctx.guardrail);
    const summary = (revs.length && revs[revs.length - 1] && revs[revs.length - 1].revisionSummary)
      || ctx.revisionSummary || null;
    const toChoice = ctx.diffTo != null ? String(ctx.diffTo) : 'current';
    let toBrief = normBrief(ctx.brief || ctx);
    let toLabel = 'Current draft';
    let toIndex = revs.length - 1;
    if (revs.length && /^\d+$/.test(toChoice)) {
      const ti = Number(toChoice);
      if (Number.isInteger(ti) && ti >= 0 && ti < revs.length) {
        toIndex = ti;
        toBrief = normBrief(revs[ti] && revs[ti].brief);
        toLabel = (revs[ti] && revs[ti].version) || ('v' + (ti + 1));
      }
    }
    const targetSummary = (revs.length && revs[toIndex] && revs[toIndex].revisionSummary) || summary;
    let changes = [];
    let unchanged = [];
    let fromLabel = 'v1';
    let fromIndex = -1;

    if (revs.length) {
      fromIndex = resolvedDiffFrom(revs, guard);
      if (Number.isInteger(toIndex) && fromIndex > toIndex && toChoice !== 'current') fromIndex = Math.max(0, toIndex - 1);
      const fromRev = revs[fromIndex];
      fromLabel = (fromRev && fromRev.version) || 'v1';
      const fromBrief = fromRev && fromRev.brief ? normBrief(fromRev.brief) : toBrief;
      const diff = diffBriefs(fromBrief, toBrief);
      changes = diff.changes;
      unchanged = diff.unchanged;
    } else if (targetSummary && Array.isArray(targetSummary.scopeCreepFlags) && targetSummary.scopeCreepFlags.length) {
      changes = targetSummary.scopeCreepFlags.map((flag) => ({
        key: guardrailKey('confirmed', flag),
        kind: 'confirmed',
        kindLabel: 'Scope change',
        status: 'added',
        before: '',
        after: flag
      }));
    }

    changes = changes.map((change) => {
      const stored = guard.classes[change.key];
      const defaultCls = change.status === 'resolved' ? 'resolved' : (matchesCreepFlag(change, targetSummary) ? 'creep' : 'included');
      return {
        ...change,
        defaultCls,
        cls: stored && GUARDRAIL_CLASSES[stored.cls] ? stored.cls : defaultCls,
        note: stored && stored.note ? stored.note : ''
      };
    });

    return { changes, unchanged, fromIndex, fromLabel, toLabel, summary: targetSummary };
  }

  function creepItemsForContext(ctx) {
    const hasRevisions = Array.isArray(ctx.revisions) && ctx.revisions.length > 0;
    const report = hasRevisions || (ctx.revisionSummary && ctx.revisionSummary.scopeCreepFlags && ctx.revisionSummary.scopeCreepFlags.length)
      ? guardrailReport({ ...ctx, brief: ctx.brief || ctx })
      : { changes: [] };
    const items = report.changes
      .filter((change) => change.cls === 'creep')
      .map((change) => ({ text: changeDisplayText(change), note: change.note || '', kindLabel: change.kindLabel }));
    if (!items.length && !hasRevisions && ctx.revisionSummary && Array.isArray(ctx.revisionSummary.scopeCreepFlags)) {
      ctx.revisionSummary.scopeCreepFlags.forEach((flag) => items.push({ text: flag, note: '', kindLabel: 'Scope change' }));
    }
    return items;
  }

  function changeDisplayText(change) {
    if (change.status === 'modified') return change.after + ' (previously: ' + change.before + ')';
    return change.after || change.before || '';
  }

  /* ---------- Brief context & exports ------------------------------------ */

  function currentContext() {
    return {
      title: state.title || state.domain,
      status: state.status,
      domain: state.domain,
      clarityPct: pct(state.clarityPct),
      confirmed: state.confirmed.slice(),
      unclear: state.unclear.slice(),
      missing: state.missing.slice(),
      quotes: state.quotes.slice(),
      checklist: state.checklist.map((item) => ({ text: item.text, done: Boolean(item.done) })),
      questions: state.questions.slice(),
      brief: currentBriefObject(),
      revisions: state.revisions,
      guardrail: state.guardrail,
      revisionSummary: state.revisionSummary,
      clientReview: state.clientReview,
      source: 'workspace'
    };
  }

  function projectContext(project) {
    const brief = normBrief(project && project.brief);
    return {
      title: (project && project.title) || brief.domain,
      status: (project && project.status) || 'Draft',
      domain: brief.domain,
      clarityPct: pct(project && project.clarityPct) || brief.clarityPct,
      confirmed: brief.confirmed,
      unclear: brief.unclear,
      missing: brief.missing,
      quotes: brief.quotes,
      checklist: brief.checklist,
      questions: brief.questions,
      brief,
      revisions: (project && project.revisions) || [],
      guardrail: (project && project.guardrail) || null,
      revisionSummary: (project && project.revisionSummary) || null,
      clientReview: (project && project.clientReview) || null,
      meta: (project && project.meta) || {},
      source: 'project'
    };
  }

  function hasContext() {
    return Boolean(state.activeId || state.rawText.trim() || latestProject());
  }

  function anyContext() {
    if (state.activeId || state.rawText.trim()) return currentContext();
    const latest = latestProject();
    if (latest) return projectContext(latest);
    showToast('Analyse or open a brief first');
    return null;
  }

  function formatBriefMarkdown(ctx) {
    const includeQuotes = preferences.exports.quotes;
    const includeQuestions = preferences.exports.questions;
    const lines = [
      '# ' + (ctx.title || ctx.domain) + ' — Project Brief (' + ctx.status + ')',
      'Type: ' + ctx.domain + ' | Clarity Score: ' + ctx.clarityPct + '/100',
      '',
      '## 1. Confirmed Requirements',
      ...(ctx.confirmed.length ? ctx.confirmed.map((item) => '- ' + item) : ['- None']),
      '',
      '## 2. Unclear Wording',
      ...(ctx.unclear.length ? ctx.unclear.map((item) => '- ' + item) : ['- None']),
      '',
      '## 3. Missing Decisions',
      ...(ctx.missing.length ? ctx.missing.map((item) => '- ' + item) : ['- None']),
      ''
    ];
    if (includeQuotes) {
      lines.push('## 4. Relevant Quotations');
      lines.push(...(ctx.quotes.length ? ctx.quotes.map((item) => '> ' + item) : ['- None']));
      lines.push('');
    }
    lines.push('## 5. Deliverables Checklist');
    lines.push(...(ctx.checklist.length ? ctx.checklist.map((item) => '- [' + (item.done ? 'x' : ' ') + '] ' + item.text) : ['- None']));
    lines.push('');
    if (includeQuestions) {
      lines.push('## 6. Client Clarification Questions');
      lines.push(...(ctx.questions.length ? ctx.questions.map((item, index) => (index + 1) + '. ' + item) : ['- None']));
    }
    return lines.join('\n');
  }

  function formatClientMessage(ctx) {
    const creep = creepItemsForContext(ctx);
    const lines = [
      'Hi there,',
      '',
      'Thanks for sharing your request for ' + (ctx.title || ctx.domain) + ' (' + ctx.domain + '). Before we lock scope and timeline, could you please confirm the following points?',
      '',
      ...(ctx.questions.length ? ctx.questions.map((item, index) => (index + 1) + '. ' + item) : ['1. Please confirm your target launch date and key deliverables.'])
    ];
    if (creep.length) {
      lines.push('', 'Scope-creep / change-order notes (not included in the current scope without a separate change order):');
      creep.forEach((item, index) => {
        lines.push((index + 1) + '. ' + item.text + (item.note ? ' — ' + item.note : ''));
      });
    }
    lines.push('', 'Once confirmed, we can finalize the kickoff plan right away.', '', 'Thanks!');
    return lines.join('\n');
  }

  function formatHandoff(ctx) {
    const creep = creepItemsForContext(ctx);
    return [
      '# Kickoff & Scope Handoff — ' + (ctx.title || ctx.domain),
      'Status: ' + ctx.status + ' | Clarity: ' + ctx.clarityPct + '/100 | Type: ' + ctx.domain,
      '',
      '## Confirmed Scope & Decisions',
      ...(ctx.confirmed.length ? ctx.confirmed.map((item) => '- ' + item) : ['- None']),
      '',
      '## Scope Creep & Change-Order Items',
      ...(creep.length
        ? creep.map((item) => '- [Change order] ' + item.text + (item.note ? ' — Impact note: ' + item.note : ''))
        : ['- None flagged']),
      '',
      '## Open Gaps Remaining',
      ...(ctx.missing.length ? ctx.missing.map((item) => '- ' + item) : ['- None']),
      '',
      '## Deliverables Checklist',
      ...(ctx.checklist.length ? ctx.checklist.map((item) => '- [' + (item.done ? 'x' : ' ') + '] ' + item.text) : ['- None']),
      '',
      '## Clarification Questions',
      ...(ctx.questions.length ? ctx.questions.map((item, index) => (index + 1) + '. ' + item) : ['- None'])
    ].join('\n');
  }

  function agreementApprovalState(review, totalChecklist) {
    if (!review) return { label: 'Pending client approval', signed: false };
    const answers = review.answers && typeof review.answers === 'object' ? review.answers : {};
    const checklist = review.checklist && typeof review.checklist === 'object' ? review.checklist : {};
    const answerCount = Object.keys(answers).filter((key) => String(answers[key] || '').trim()).length;
    const statuses = Object.keys(checklist).map((key) => checklist[key]).filter(Boolean);
    const hasResponses = Boolean(answerCount || statuses.length || review.name || review.note);
    if (!hasResponses) return { label: 'Pending client approval', signed: false };
    const blocked = statuses.some((value) => value === 'needs_adjustment' || value === 'unsure');
    if (blocked) return { label: 'Response received — adjustments or questions remain', signed: false };
    if (!statuses.length) return { label: 'Response received — awaiting deliverable sign-off', signed: false };
    const total = Number.isFinite(totalChecklist) && totalChecklist > 0 ? totalChecklist : statuses.length;
    const approved = statuses.filter((value) => value === 'approved').length;
    if (approved < total) {
      return { label: 'Partial response — ' + (total - approved) + ' deliverable' + (total - approved === 1 ? '' : 's') + ' still undecided', signed: false };
    }
    return { label: review.importedAt ? 'Signed off — response imported' : 'Client approved — ready to import', signed: true };
  }

  function formatClientScopeAgreement(ctx) {
    const review = normClientReview(ctx.clientReview);
    const approval = agreementApprovalState(ctx.clientReview ? review : null, ctx.checklist.length);
    const report = Array.isArray(ctx.revisions) && ctx.revisions.length
      ? guardrailReport({ ...ctx, brief: ctx.brief || ctx })
      : { changes: [] };
    const creep = creepItemsForContext(ctx);
    const includedChanges = report.changes.filter((change) => change.cls === 'included' && change.status !== 'resolved');
    const resolvedChanges = report.changes.filter((change) => change.cls === 'resolved');
    const meta = ctx.meta && typeof ctx.meta === 'object' ? ctx.meta : {};
    const timeline = (meta.timelineHint || '').trim();
    const budget = (meta.budgetHint || '').trim();
    const dateValue = review.importedAt || review.updatedAt;
    const dateLabel = dateValue ? formatDate(dateValue) : '—';
    const lines = [
      '# Client Scope Agreement & Summary — ' + (ctx.title || ctx.domain),
      'Status: ' + ctx.status + ' | Domain: ' + ctx.domain + ' | Clarity: ' + ctx.clarityPct + '/100',
      ...(timeline || budget ? ['Timeline: ' + (timeline || 'Not set') + ' | Budget: ' + (budget || 'Not set')] : []),
      'Prepared: ' + formatDate(new Date().toISOString()),
      '',
      '## 1. Project Overview',
      '- Project: ' + (ctx.title || ctx.domain),
      '- Type / domain: ' + ctx.domain,
      '- Current clarity score: ' + ctx.clarityPct + '/100',
      '- Confirmed requirements: ' + ctx.confirmed.length + ' | Deliverables: ' + ctx.checklist.length + ' | Open questions: ' + ctx.questions.length,
      '',
      '## 2. Confirmed Scope',
      ...(ctx.confirmed.length ? ctx.confirmed.map((item) => '- ' + item) : ['- None confirmed yet']),
      '',
      '## 3. Deliverables & Acceptance Checklist',
      ...(ctx.checklist.length
        ? ctx.checklist.map((item) => '- [' + (item.done ? 'x' : ' ') + '] ' + item.text + ' — ' + (item.done ? 'accepted / complete' : 'pending acceptance'))
        : ['- None listed']),
      '',
      '## 4. Open Questions & Assumptions',
      ...(ctx.questions.length ? ctx.questions.map((item, index) => (index + 1) + '. ' + item) : ['- No open clarification questions']),
      ...(ctx.unclear.length ? ['', 'Assumptions / wording still being clarified:'] : []),
      ...(ctx.unclear.length ? ctx.unclear.map((item) => '- ' + item) : []),
      ...(ctx.missing.length ? ['', 'Open decisions / assumptions to confirm:'] : []),
      ...(ctx.missing.length ? ctx.missing.map((item) => '- ' + item) : []),
      '',
      '## 5. Change-Order & Scope-Creep Notes',
      ...(creep.length
        ? creep.map((item) => '- [Change order] ' + item.text + (item.note ? ' — Impact: ' + item.note : ' — Impact: to be confirmed before work starts'))
        : ['- No scope-creep items flagged']),
      ...(includedChanges.length ? ['', 'Included scope changes:', ...includedChanges.map((change) => '- ' + changeDisplayText(change) + ' — Included in scope' + (change.note ? ' — ' + change.note : ''))] : []),
      ...(resolvedChanges.length ? ['', 'Resolved gaps:', ...resolvedChanges.map((change) => '- ' + changeDisplayText(change) + ' — Resolved')] : []),
      '',
      '## 6. Client Approval',
      '- Approval status: ' + approval.label,
      '- Client name: ' + (review.name || '____________________'),
      '- Date: ' + dateLabel,
      '- Client notes: ' + (review.note || 'None'),
      '- Signature: ____________________________'
    ];
    return lines.join('\n');
  }

  function agreementContext() {
    if (state.activeId || state.rawText.trim()) {
      return {
        ...currentContext(),
        meta: collectMetaHints(),
        clientReview: state.clientReview
      };
    }
    const latest = latestProject();
    if (!latest) return null;
    return projectContext(latest);
  }

  function previewScopeAgreement(ctx) {
    if (!ctx) return;
    openArtifact({
      title: 'Client scope agreement',
      sub: 'Overview, confirmed scope, deliverables, open questions, change orders and approval block.',
      text: formatClientScopeAgreement(ctx),
      filename: 'BriefReady-scope-agreement-' + slugify(ctx.title) + '.md'
    });
  }

  /* ---------- Platform type presets -------------------------------------- */

  function renderPresetKit() {
    document.querySelectorAll('#preset-row .preset-chip, .preset-chip').forEach((chip) => {
      const active = chip.getAttribute('data-preset') === state.scopePreset;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function clearScopePreset(options = {}) {
    if (!state.scopePreset) return;
    state.scopePreset = null;
    renderPresetKit();
    if (state.activeId) saveCurrentProject();
    if (!options.silent) showToast('Platform type cleared');
  }

  function toggleScopePreset(key) {
    const next = normPresetKey(key);
    if (!next) return;
    if (state.scopePreset === next) {
      clearScopePreset();
      return;
    }
    state.scopePreset = next;
    renderPresetKit();
    if (state.activeId) saveCurrentProject();
    showToast(SCOPE_PRESETS[next].label + ' selected — details included automatically in the next analysis');
  }

  /* ---------- Revision diff & scope guardrail UI ------------------------- */

  const DIFF_STATUS_LABELS = {
    added: 'Added',
    modified: 'Modified',
    resolved: 'Resolved'
  };

  function renderGuardrailPanel() {
    const panel = $('revision-guardrail');
    if (!panel) return;
    const revs = Array.isArray(state.revisions) ? state.revisions : [];
    const hasSummaryFlags = Boolean(state.revisionSummary && Array.isArray(state.revisionSummary.scopeCreepFlags) && state.revisionSummary.scopeCreepFlags.length);
    const visible = Boolean(state.activeId) && (revs.length >= 2 || hasSummaryFlags);
    panel.classList.toggle('hidden', !visible);
    if (!visible) {
      // Drop stale picker options from the previously open brief so they can never leak into this one.
      const staleFrom = $('diff-from-select');
      const staleTo = $('diff-to-select');
      if (staleFrom) staleFrom.innerHTML = '';
      if (staleTo) staleTo.innerHTML = '';
      return;
    }

    let fromIndex = resolvedDiffFrom(revs, normGuardrail({ ...state.guardrail, from: state.diffFrom != null ? state.diffFrom : state.guardrail.from }));
    if (state.diffFrom != null && Number.isInteger(Number(state.diffFrom))) {
      const chosen = Number(state.diffFrom);
      if (chosen >= 0 && chosen < revs.length) fromIndex = chosen;
    }
    if (!revs.length) fromIndex = -1;
    if (fromIndex < 0) fromIndex = 0;
    if (revs.length && fromIndex > revs.length - 1) fromIndex = Math.max(0, revs.length - 1);

    const fromSelect = $('diff-from-select');
    const toSelect = $('diff-to-select');
    if (fromSelect) {
      fromSelect.innerHTML = '';
      if (!revs.length) {
        const option = document.createElement('option');
        option.value = '0';
        option.textContent = 'No snapshots';
        fromSelect.appendChild(option);
      } else {
        revs.forEach((rev, idx) => {
          const option = document.createElement('option');
          option.value = String(idx);
          option.textContent = (rev.version || 'v' + (idx + 1)) + (rev.savedAt ? ' · ' + rev.savedAt : '');
          fromSelect.appendChild(option);
        });
        fromSelect.value = String(fromIndex);
      }
    }

    let toValue = state.diffTo != null ? String(state.diffTo) : 'current';
    if (toValue !== 'current') {
      const n = Number(toValue);
      if (!Number.isInteger(n) || n <= fromIndex || n >= revs.length) toValue = 'current';
    }
    if (toSelect) {
      toSelect.innerHTML = '';
      const currentOption = document.createElement('option');
      currentOption.value = 'current';
      currentOption.textContent = 'Current draft (live edits)';
      toSelect.appendChild(currentOption);
      for (let idx = fromIndex + 1; idx < revs.length; idx += 1) {
        const option = document.createElement('option');
        option.value = String(idx);
        option.textContent = (revs[idx].version || 'v' + (idx + 1)) + ' snapshot';
        toSelect.appendChild(option);
      }
      toSelect.value = toValue;
    }

    state.diffFrom = fromIndex;
    state.guardrail.from = fromIndex;
    state.diffTo = toValue;

    const report = guardrailReport({ ...currentContext(), diffTo: state.diffTo });
    const counts = { added: 0, modified: 0, resolved: 0, creep: 0, included: 0, unchanged: report.unchanged.length };
    report.changes.forEach((change) => {
      counts[change.status] = (counts[change.status] || 0) + 1;
      if (change.cls === 'creep') counts.creep += 1;
      if (change.cls === 'included') counts.included += 1;
    });

    const summaryEl = $('guardrail-summary');
    if (summaryEl) {
      summaryEl.innerHTML =
        '<div class="diff-summary-pills">' +
          '<span class="diff-count is-added">+ ' + counts.added + ' added</span>' +
          '<span class="diff-count is-modified">~ ' + counts.modified + ' modified</span>' +
          '<span class="diff-count is-resolved">✓ ' + counts.resolved + ' resolved</span>' +
          '<span class="diff-count is-unchanged">= ' + counts.unchanged + ' unchanged</span>' +
        '</div>' +
        '<p class="diff-summary-note">Comparing <b>' + escHtml(report.fromLabel) + '</b> → <b>' + escHtml(report.toLabel) + '</b>' +
        (counts.creep ? ' · <span class="diff-creep-note">' + counts.creep + ' change-order item' + (counts.creep === 1 ? '' : 's') + ' flagged</span>' : '') +
        '</p>';
    }

    const body = $('guardrail-body');
    if (!body) return;
    body.innerHTML = '';
    if (!report.changes.length) {
      const empty = el('div', 'guardrail-empty');
      empty.appendChild(el('strong', '', 'No changes between ' + report.fromLabel + ' and ' + report.toLabel));
      empty.appendChild(el('span', '', 'Edit the brief, import client responses, or run a follow-up revision to see added, modified and resolved items here.'));
      body.appendChild(empty);
    } else {
      const list = el('div', 'diff-list');
      report.changes.forEach((change) => {
        const row = el('article', 'diff-row is-' + change.status);
        row.setAttribute('data-key', change.key);
        const top = el('div', 'diff-row-top');
        top.appendChild(el('span', 'diff-tag is-' + change.status, DIFF_STATUS_LABELS[change.status] || change.status));
        top.appendChild(el('span', 'diff-section', change.kindLabel));
        top.appendChild(el('span', 'diff-cls-chip cls-' + GUARDRAIL_CLASSES[change.cls].cls, GUARDRAIL_CLASSES[change.cls].label));
        row.appendChild(top);

        const text = el('div', 'diff-text');
        if (change.status === 'modified') {
          text.appendChild(el('span', 'diff-before', change.before));
          text.appendChild(el('span', 'diff-arrow-mini', '→'));
          text.appendChild(el('span', 'diff-after', change.after));
        } else if (change.status === 'resolved') {
          text.appendChild(el('span', 'diff-before', change.before));
        } else {
          text.appendChild(el('span', 'diff-after', change.after));
        }
        row.appendChild(text);

        const controls = el('div', 'diff-controls');
        const seg = el('div', 'diff-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Classify change');
        Object.keys(GUARDRAIL_CLASSES).forEach((clsKey) => {
          const def = GUARDRAIL_CLASSES[clsKey];
          const btn = el('button', 'diff-class-btn cls-' + def.cls + (change.cls === clsKey ? ' is-active' : ''), def.short);
          btn.type = 'button';
          btn.setAttribute('data-cls', clsKey);
          btn.setAttribute('aria-pressed', String(change.cls === clsKey));
          btn.title = def.label;
          btn.addEventListener('click', () => {
            const currentNoteInput = row.querySelector('.diff-note');
            const note = currentNoteInput ? currentNoteInput.value.trim() : '';
            state.guardrail.classes[change.key] = { cls: clsKey, note };
            renderGuardrailPanel();
            saveCurrentProject();
            showToast('Classified as ' + def.label);
          });
          seg.appendChild(btn);
        });
        controls.appendChild(seg);

        const noteInput = document.createElement('input');
        noteInput.type = 'text';
        noteInput.className = 'input diff-note';
        noteInput.placeholder = 'Optional note: timeline or estimate impact';
        noteInput.maxLength = 320;
        noteInput.value = change.note;
        noteInput.setAttribute('aria-label', 'Scope impact note for ' + change.kindLabel);
        noteInput.addEventListener('change', () => {
          const activeBtn = row.querySelector('.diff-class-btn[aria-pressed="true"]');
          const cls = activeBtn ? activeBtn.getAttribute('data-cls') : change.cls;
          state.guardrail.classes[change.key] = { cls, note: noteInput.value.trim().slice(0, 320) };
          saveCurrentProject();
        });
        controls.appendChild(noteInput);
        row.appendChild(controls);
        list.appendChild(row);
      });
      body.appendChild(list);
    }

    if (report.unchanged.length) {
      const details = el('details', 'guardrail-unchanged');
      const summary = document.createElement('summary');
      summary.textContent = report.unchanged.length + ' unchanged item' + (report.unchanged.length === 1 ? '' : 's') + ' preserved';
      details.appendChild(summary);
      const ul = el('ul', 'guardrail-unchanged-list');
      report.unchanged.slice(0, 40).forEach((item) => {
        const li = document.createElement('li');
        li.appendChild(el('span', 'diff-section', item.kindLabel));
        li.appendChild(el('span', '', item.text));
        ul.appendChild(li);
      });
      details.appendChild(ul);
      body.appendChild(details);
    }
  }

  /* ---------- Client clarification, review & sign-off -------------------- */

  const CLIENT_VIEW = { payload: null, fromWorkspace: false };

  function clientSnapshotEqual(a, b) {
    if (!a || !b) return false;
    const aq = Array.isArray(a.questions) ? a.questions : [];
    const bq = Array.isArray(b.questions) ? b.questions : [];
    const ac = Array.isArray(a.checklist) ? a.checklist : [];
    const bc = Array.isArray(b.checklist) ? b.checklist : [];
    return aq.length === bq.length && ac.length === bc.length
      && aq.every((item, idx) => item === bq[idx])
      && ac.every((item, idx) => item === bc[idx]);
  }

  function currentClientSnapshot() {
    return {
      title: state.title || state.domain || 'Project brief',
      domain: state.domain || 'General Website',
      questions: state.questions.filter((item) => String(item || '').trim()).slice(0, 40).map((item) => String(item).trim().slice(0, 2000)),
      checklist: state.checklist.map((item) => String((item && item.text) || '').trim()).filter(Boolean).slice(0, 40).map((item) => item.slice(0, 2000))
    };
  }

  function clientSnapshotNow() {
    return {
      title: state.title || state.domain || 'Project brief',
      domain: state.domain || 'General Website',
      questions: state.questions.filter((item) => String(item || '').trim()).slice(0, 40).map((item) => String(item).trim().slice(0, 2000)),
      checklist: state.checklist.map((item) => String((item && item.text) || '').trim()).filter(Boolean).slice(0, 40).map((item) => item.slice(0, 2000))
    };
  }

  function remapClientReview(rawReview, snapshot) {
    const review = normClientReview(rawReview);
    const old = review.snapshot;
    if (!old || clientSnapshotEqual(old, snapshot)) return { ...review, snapshot };
    const answers = {};
    const oldQuestions = Array.isArray(old.questions) ? old.questions : [];
    snapshot.questions.forEach((question, index) => {
      const oldIndex = oldQuestions.indexOf(question);
      if (oldIndex >= 0 && review.answers[oldIndex]) {
        answers[index] = review.answers[oldIndex];
      } else if (!oldQuestions.length && review.answers[index]) {
        answers[index] = review.answers[index];
      }
    });
    const oldChecklist = Array.isArray(old.checklist) ? old.checklist : [];
    const checklist = {};
    snapshot.checklist.forEach((text, index) => {
      const oldIndex = oldChecklist.indexOf(text);
      if (oldIndex >= 0 && review.checklist[oldIndex]) {
        checklist[index] = review.checklist[oldIndex];
      } else if (!oldChecklist.length && review.checklist[index]) {
        checklist[index] = review.checklist[index];
      }
    });
    return { ...review, answers, checklist, snapshot };
  }

  function hasClientResponses(review) {
    if (!review) return false;
    const answers = review.answers && typeof review.answers === 'object' ? review.answers : {};
    const checklist = review.checklist && typeof review.checklist === 'object' ? review.checklist : {};
    return Object.keys(answers).some((key) => String(answers[key] || '').trim())
      || Object.keys(checklist).some((key) => Boolean(checklist[key]))
      || Boolean(String(review.note || '').trim());
  }

  function clientReviewStats(review, snapshot) {
    const snap = snapshot || (review && review.snapshot) || currentClientSnapshot();
    const answers = review && review.answers ? review.answers : {};
    const decisions = review && review.checklist ? review.checklist : {};
    const stats = {
      totalQuestions: snap.questions.length,
      answered: 0,
      totalChecklist: snap.checklist.length,
      approved: 0,
      needs: 0,
      unsure: 0,
      undecided: 0,
      needsItems: [],
      unsureItems: [],
      approvedItems: [],
      answers: []
    };
    snap.questions.forEach((question, index) => {
      const answer = String(answers[index] || '').trim();
      if (answer) {
        stats.answered += 1;
        stats.answers.push({ question, answer, index });
      }
    });
    snap.checklist.forEach((text, index) => {
      const status = decisions[index] || '';
      if (status === 'approved') { stats.approved += 1; stats.approvedItems.push(text); }
      else if (status === 'needs_adjustment') { stats.needs += 1; stats.needsItems.push(text); }
      else if (status === 'unsure') { stats.unsure += 1; stats.unsureItems.push(text); }
      else stats.undecided += 1;
    });
    return stats;
  }

  function workspaceClientPayload() {
    const snapshot = currentClientSnapshot();
    const review = remapClientReview(state.clientReview, snapshot);
    return {
      v: 1,
      kind: 'briefready-client-review',
      clientId: state.activeId || null,
      title: snapshot.title,
      domain: snapshot.domain,
      questions: snapshot.questions,
      checklist: snapshot.checklist,
      answers: review.answers,
      decisions: review.checklist,
      name: review.name || '',
      note: review.note || '',
      updatedAt: review.updatedAt || null,
      simulated: Boolean(review.simulated)
    };
  }

  function clientViewPayload() {
    if (!CLIENT_VIEW.payload) return null;
    return CLIENT_VIEW.payload;
  }

  function encodeClientPayload(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodeClientPayload(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('Paste a response code or state link first.');
    if (/^https?:\/\//i.test(text) || text.includes('clientReview=')) {
      const match = text.match(/[?&#]clientReview=([^&#\s]+)/);
      if (match) {
        text = decodeURIComponent(match[1]);
      } else {
        try {
          const parsedUrl = new URL(text);
          const value = parsedUrl.searchParams.get('clientReview');
          if (value) text = value;
        } catch { /* keep original */ }
      }
    }
    text = text.replace(/^["']|["']$/g, '').trim();
    if (!text) throw new Error('Paste a response code or state link first.');
    const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    let decoded;
    try {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      decoded = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new Error('That response code could not be read. Ask for a fresh copy or state link.');
    }
    if (!decoded || typeof decoded !== 'object' || decoded.kind !== 'briefready-client-review') {
      throw new Error('That code is not a BriefReady client response.');
    }
    const questions = normStringArray(decoded.questions).slice(0, 40).map((item) => item.slice(0, 2000));
    const checklist = Array.isArray(decoded.checklist)
      ? decoded.checklist.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim().slice(0, 2000)).slice(0, 40)
      : [];
    const snapshot = {
      title: String(decoded.title || 'Project brief').slice(0, 160) || 'Project brief',
      domain: String(decoded.domain || 'General Website').slice(0, 120) || 'General Website',
      questions,
      checklist
    };
    const review = normClientReview({
      answers: decoded.answers,
      checklist: decoded.decisions || decoded.checklist,
      name: decoded.name,
      note: decoded.note,
      updatedAt: decoded.updatedAt,
      simulated: decoded.simulated,
      snapshot
    });
    const payload = {
      v: 1,
      kind: 'briefready-client-review',
      clientId: String(decoded.clientId || '').slice(0, 120) || null,
      title: snapshot.title,
      domain: snapshot.domain,
      questions: snapshot.questions,
      checklist: snapshot.checklist,
      answers: review.answers,
      decisions: review.checklist,
      name: review.name,
      note: review.note,
      updatedAt: review.updatedAt,
      simulated: Boolean(review.simulated)
    };
    return { payload, snapshot, review, clientId: payload.clientId };
  }

  function clientStateLink(payload) {
    const code = encodeClientPayload(payload);
    return location.origin + location.pathname + '?clientReview=' + code + '#workspace';
  }

  function clientStatusMeta(review, stats, awaitingImport) {
    if (!hasClientResponses(review)) {
      return { cls: 'chip gray', label: 'No responses yet' };
    }
    if (review.importedAt && !awaitingImport) {
      return { cls: 'chip green', label: 'Imported into brief' };
    }
    if (stats.needs || stats.unsure) {
      return { cls: 'chip amber', label: 'Responses ready · needs follow-up' };
    }
    return { cls: 'chip blue', label: 'Responses ready to import' };
  }

  function clientSummaryTextFromPayload(payload) {
    if (!payload) return 'No client response data loaded yet.';
    const review = {
      answers: payload.answers || {},
      checklist: payload.decisions || {},
      name: payload.name || '',
      note: payload.note || ''
    };
    const snapshot = {
      title: payload.title || 'Project brief',
      domain: payload.domain || 'General Website',
      questions: Array.isArray(payload.questions) ? payload.questions : [],
      checklist: Array.isArray(payload.checklist) ? payload.checklist : []
    };
    const stats = clientReviewStats(review, snapshot);
    const approval = agreementApprovalState({ ...review, importedAt: null, updatedAt: payload.updatedAt }, snapshot.checklist.length);
    const lines = [
      'CLIENT RESPONSE & SIGN-OFF SUMMARY',
      'Project: ' + snapshot.title + ' (' + snapshot.domain + ')',
      'Client: ' + (review.name || 'Not provided'),
      'Approval status: ' + approval.label,
      'Last updated: ' + (payload.updatedAt ? formatDate(payload.updatedAt) : '—'),
      '',
      'Clarification answers (' + stats.answered + '/' + stats.totalQuestions + ' answered)',
      ...snapshot.questions.map((question, index) => {
        const answer = String(review.answers[index] || '').trim();
        return (index + 1) + '. ' + question + '\n   Answer: ' + (answer || 'No answer yet');
      }),
      '',
      'Deliverable sign-off (' + (stats.approved + stats.needs + stats.unsure) + '/' + stats.totalChecklist + ' decided)',
      ...snapshot.checklist.map((text, index) => {
        const status = review.checklist[index] || '';
        return '- [' + (CLIENT_STATUS_LABELS[status] || CLIENT_STATUS_LABELS['']) + '] ' + text;
      }),
      '',
      'Needs Adjustment: ' + (stats.needsItems.length ? stats.needsItems.join('; ') : 'None'),
      'Unsure / Questions: ' + (stats.unsureItems.length ? stats.unsureItems.join('; ') : 'None'),
      'Client note: ' + (review.note || 'None'),
      '',
      'Return this response by copying the response code or state link from the client view and sending it to your freelancer.'
    ];
    return lines.join('\n');
  }

  function loadClientViewPayload(payload, options = {}) {
    if (!payload) return;
    if (!options.fromWorkspace) hideAuthGate();
    const snapshot = {
      title: String(payload.title || 'Project brief').slice(0, 160) || 'Project brief',
      domain: String(payload.domain || 'General Website').slice(0, 120) || 'General Website',
      questions: normStringArray(payload.questions).slice(0, 40).map((item) => item.slice(0, 2000)),
      checklist: Array.isArray(payload.checklist)
        ? payload.checklist.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim().slice(0, 2000)).slice(0, 40)
        : []
    };
    CLIENT_VIEW.payload = {
      v: 1,
      kind: 'briefready-client-review',
      clientId: options.fromWorkspace ? (state.activeId || payload.clientId || null) : (payload.clientId || null),
      title: snapshot.title,
      domain: snapshot.domain,
      questions: snapshot.questions,
      checklist: snapshot.checklist,
      answers: { ...(payload.answers || {}) },
      decisions: { ...(payload.decisions || payload.checklist || {}) },
      name: String(payload.name || '').slice(0, 80),
      note: String(payload.note || '').slice(0, 2000),
      updatedAt: payload.updatedAt || new Date().toISOString(),
      simulated: Boolean(payload.simulated)
    };
    CLIENT_VIEW.fromWorkspace = Boolean(options.fromWorkspace);
    enterClientMode();
  }

  function enterClientMode() {
    if (!CLIENT_VIEW.payload) return;
    state.clientMode = true;
    document.body.classList.add('client-mode');
    showView('workspace', { keepScroll: true, updateHash: false });
    renderClientMode();
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch { /* ignore */ }
  }

  function exitClientMode() {
    if (!state.clientMode && !document.body.classList.contains('client-mode')) return;
    state.clientMode = false;
    pendingClientCode = '';
    document.body.classList.remove('client-mode');
    const url = new URL(location.href);
    if (url.searchParams.has('clientReview')) {
      url.searchParams.delete('clientReview');
      try { history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + (url.hash || '#workspace')); } catch { /* ignore */ }
    }
    if (state.activeId) {
      saveCurrentProject();
      renderAll();
    }
  }

  function syncClientViewToWorkspace() {
    if (!CLIENT_VIEW.fromWorkspace || !CLIENT_VIEW.payload || !state.activeId) return;
    const payload = CLIENT_VIEW.payload;
    // Never write one brief's client answers into a different open brief.
    if (payload.clientId && payload.clientId !== state.activeId) return;
    const snapshot = {
      title: payload.title,
      domain: payload.domain,
      questions: payload.questions.slice(),
      checklist: payload.checklist.slice()
    };
    const previous = normClientReview(state.clientReview);
    const review = normClientReview({
      answers: payload.answers,
      checklist: payload.decisions,
      name: payload.name,
      note: payload.note,
      updatedAt: new Date().toISOString(),
      importedAt: null,
      followUps: previous.followUps,
      simulated: Boolean(payload.simulated || previous.simulated),
      snapshot,
      clientId: state.activeId
    });
    const targetId = state.activeId;
    clearTimeout(clientSaveTimer);
    clientSaveTimer = setTimeout(() => {
      clientSaveTimer = null;
      if (!state.activeId || state.activeId !== targetId) return;
      if (payload.clientId && payload.clientId !== state.activeId) return;
      saveCurrentProject();
      renderClientReviewPanel();
    }, 320);
  }

  function updateClientModeSummary() {
    const payload = clientViewPayload();
    if (!payload) return;
    const pre = $('client-mode-summary');
    if (pre) pre.textContent = clientSummaryTextFromPayload(payload);
    const snapshot = { questions: payload.questions || [], checklist: payload.checklist || [] };
    const stats = clientReviewStats({ answers: payload.answers, checklist: payload.decisions }, snapshot);
    setText('cm-answered-count', stats.answered + '/' + stats.totalQuestions);
    setText('cm-decided-count', (stats.approved + stats.needs + stats.unsure) + '/' + stats.totalChecklist);
    setText('cm-approved-count', stats.approved);
    setText('cm-followup-count', stats.needs + stats.unsure);
    const status = $('cm-status-text');
    if (status) {
      status.textContent = (stats.approved + stats.needs + stats.unsure) === 0 && stats.answered === 0
        ? 'No responses yet — answers and deliverable decisions will appear in the summary.'
        : 'Response ready — copy the summary, response code or state link to send it back.';
    }
  }

  function renderClientMode() {
    const host = $('client-mode-body');
    const payload = clientViewPayload();
    if (!host || !payload) return;
    const questions = Array.isArray(payload.questions) ? payload.questions : [];
    const checklist = Array.isArray(payload.checklist) ? payload.checklist : [];
    const answers = payload.answers || {};
    const decisions = payload.decisions || {};
    const stats = clientReviewStats({ answers, checklist: decisions }, { questions, checklist });

    let questionsHtml = '';
    if (!questions.length) {
      questionsHtml = '<p class="cm-empty">No open clarification questions right now.</p>';
    } else {
      questionsHtml = questions.map((question, index) => {
        const value = String(answers[index] || '');
        const answered = Boolean(value.trim());
        return '<div class="cm-q-card' + (answered ? ' is-answered' : '') + '" data-cm-q="' + index + '">' +
          '<div class="cm-q-top"><span class="cm-q-num">' + (index + 1) + '</span><span class="cm-q-state">' + (answered ? 'Answered' : 'Open') + '</span></div>' +
          '<label for="cm-answer-' + index + '">' + escHtml(question) + '</label>' +
          '<textarea id="cm-answer-' + index + '" data-cm-field="answer" data-cm-index="' + index + '" rows="2" maxlength="2000" placeholder="Type your answer here…">' + escHtml(value) + '</textarea>' +
        '</div>';
      }).join('');
    }

    let checklistHtml = '';
    if (!checklist.length) {
      checklistHtml = '<p class="cm-empty">No deliverables are listed for sign-off yet.</p>';
    } else {
      checklistHtml = checklist.map((text, index) => {
        const current = decisions[index] || '';
        const statusLabel = current ? CLIENT_STATUS_LABELS[current] : 'No decision yet';
        const btn = (status, label, cls) =>
          '<button type="button" class="cm-status-btn ' + cls + (current === status ? ' is-active' : '') + '" data-cm-status="' + status + '" data-cm-index="' + index + '" aria-pressed="' + (current === status ? 'true' : 'false') + '">' + label + '</button>';
        return '<div class="cm-check-row is-' + (current || 'undecided') + '" data-cm-check="' + index + '">' +
          '<div class="cm-check-top"><span class="cm-check-text">' + escHtml(text) + '</span><span class="cm-check-state">' + escHtml(statusLabel) + '</span></div>' +
          '<div class="cm-status-group" role="group" aria-label="Decision for ' + escHtml(text) + '">' +
            btn('approved', 'Approved', 'is-approved') +
            btn('needs_adjustment', 'Needs Adjustment', 'is-adjust') +
            btn('unsure', 'Unsure / Question', 'is-unsure') +
          '</div>' +
        '</div>';
      }).join('');
    }

    host.innerHTML =
      '<div class="cm-hero">' +
        '<div class="cm-hero-copy">' +
          '<p class="eyebrow">Client clarification &amp; sign-off</p>' +
          '<h1>' + escHtml(payload.title || 'Project brief') + '</h1>' +
          '<p class="sub">Review the open questions and deliverables below. Answer what you can, then mark each deliverable <b>Approved</b>, <b>Needs Adjustment</b>, or <b>Unsure / Question</b>. No account is needed.</p>' +
          '<div class="cm-hero-chips">' +
            '<span class="chip blue">' + escHtml(payload.domain || 'General Website') + '</span>' +
            '<span class="chip violet">Questions answered <b id="cm-answered-count">' + stats.answered + '/' + stats.totalQuestions + '</b></span>' +
            '<span class="chip green">Deliverables decided <b id="cm-decided-count">' + (stats.approved + stats.needs + stats.unsure) + '/' + stats.totalChecklist + '</b></span>' +
            (payload.simulated ? '<span class="chip amber">Simulated client response</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="cm-orbs" aria-hidden="true"><span class="cm-ring"></span><span class="cm-ring r2"></span><span class="cm-cube"><i></i><i></i><i></i><i></i><i></i><i></i></span><span class="cm-sphere"></span></div>' +
      '</div>' +
      '<div class="cm-grid">' +
        '<div class="cm-main">' +
          '<section class="cm-card">' +
            '<div class="cm-card-head"><div><h2>Client Clarification Questions</h2><p>Your answers become confirmed requirements when they are imported into the brief.</p></div><span class="cm-count">' + stats.answered + '/' + stats.totalQuestions + '</span></div>' +
            '<div class="cm-q-list">' + questionsHtml + '</div>' +
          '</section>' +
          '<section class="cm-card">' +
            '<div class="cm-card-head"><div><h2>Deliverables Checklist</h2><p>Approve each deliverable or flag what needs a second look.</p></div>' +
              '<button type="button" class="btn btn-soft btn-sm" data-cm-action="mark-all">Mark all Approved</button></div>' +
            '<div class="cm-check-list">' + checklistHtml + '</div>' +
          '</section>' +
        '</div>' +
        '<aside class="cm-side">' +
          '<section class="cm-card cm-signoff">' +
            '<h2>Sign-off details</h2>' +
            '<div class="cm-sign-stats">' +
              '<div class="cm-stat"><b id="cm-approved-count">' + stats.approved + '</b><span>Approved</span></div>' +
              '<div class="cm-stat"><b id="cm-followup-count">' + (stats.needs + stats.unsure) + '</b><span>Needs follow-up</span></div>' +
            '</div>' +
            '<label class="cm-field" for="cm-name"><span>Your name</span><input id="cm-name" type="text" maxlength="80" placeholder="Full name" data-cm-field="name" value="' + escHtml(payload.name || '') + '" autocomplete="name" /></label>' +
            '<label class="cm-field" for="cm-note"><span>Notes (optional)</span><textarea id="cm-note" rows="3" maxlength="2000" placeholder="Anything the team should know…" data-cm-field="note">' + escHtml(payload.note || '') + '</textarea></label>' +
            '<div class="cm-actions">' +
              '<button type="button" class="btn btn-primary btn-sm cm-btn-summary" data-cm-action="copy-summary">Copy response summary</button>' +
              '<button type="button" class="btn btn-green btn-sm cm-btn-code" data-cm-action="copy-code">Copy response code</button>' +
              '<button type="button" class="btn btn-violet btn-sm cm-btn-link" data-cm-action="copy-link">Copy state link</button>' +
              '<button type="button" class="btn btn-soft btn-sm cm-btn-json" data-cm-action="copy-json">Copy JSON payload</button>' +
            '</div>' +
            '<p id="cm-status-text" class="cm-hint" role="status" aria-live="polite">Response ready — copy the summary, response code or state link to send it back.</p>' +
          '</section>' +
          '<section class="cm-card">' +
            '<h2>Client Response &amp; Sign-Off Summary</h2>' +
            '<pre id="client-mode-summary" class="cm-summary" tabindex="0"></pre>' +
          '</section>' +
          '<p class="cm-foot-note">Send the response code or state link back to your freelancer so they can import these answers into the brief. Internal notes, raw request text and scoring are not shown in this view.</p>' +
        '</aside>' +
      '</div>';

    const pre = $('client-mode-summary');
    if (pre) pre.textContent = clientSummaryTextFromPayload(payload);
  }

  function renderClientReviewPanel() {
    const panel = $('client-review-panel');
    if (!panel) return;
    const hasBrief = Boolean(state.activeId);
    panel.classList.toggle('hidden', !hasBrief);
    if (!hasBrief) return;
    const ident = activeBriefIdentity();
    setText('client-brief-title', ident.title);
    setText('client-brief-meta', ident.meta);
    let review = normClientReview(state.clientReview);
    if (review.clientId && review.clientId !== state.activeId) review = normClientReview(null);
    const snapshot = review.snapshot && (review.snapshot.questions.length || review.snapshot.checklist.length || review.snapshot.title)
      ? review.snapshot
      : currentClientSnapshot();
    const stats = clientReviewStats(review, snapshot);
    const responded = hasClientResponses(review);
    const awaitingImport = responded && (!review.importedAt || review.updatedAt !== review.importedAt);
    const meta = clientStatusMeta(review, stats, awaitingImport);
    const briefBox = $('client-review-brief');
    if (briefBox) {
      briefBox.classList.toggle('is-live', responded);
      briefBox.classList.toggle('is-approved', responded && !awaitingImport && !stats.needs && !stats.unsure);
      briefBox.classList.toggle('is-pending', responded && awaitingImport);
      briefBox.classList.toggle('is-changes', Boolean(stats.needs || stats.unsure));
    }
    setText('client-brief-response', !responded
      ? 'No client response loaded for this brief'
      : (awaitingImport
          ? 'Response from ' + (review.name || 'client') + ' ready to import'
          : 'Imported into this brief · ' + stats.answered + ' answer' + (stats.answered === 1 ? '' : 's') + ' · ' + (stats.approved + stats.needs + stats.unsure) + ' decision' + ((stats.approved + stats.needs + stats.unsure) === 1 ? '' : 's')));
    const chip = $('client-review-status');
    if (chip) {
      chip.className = meta.cls;
      chip.innerHTML = '<span class="dot"></span> ' + escHtml(meta.label);
    }
    const importBtn = $('client-import-btn');
    if (importBtn) {
      importBtn.disabled = !awaitingImport;
      importBtn.textContent = responded
        ? (awaitingImport ? (review.importedAt ? 'Import Updated Responses' : 'Import Client Responses') : '✓ Responses Imported')
        : 'Import Client Responses';
    }

    const summary = $('client-review-summary');
    if (!summary) return;
    if (!responded) {
      summary.innerHTML =
        '<div class="client-empty">' +
          '<strong>No client responses yet</strong>' +
          '<span>Open the client view to collect answers and deliverable decisions, or load a response code below.</span>' +
        '</div>';
      return;
    }
    const snapshotMatches = clientSnapshotEqual(snapshot, currentClientSnapshot());
    const simulatedChip = review.simulated ? '<span class="chip amber">Simulated response</span>' : '';
    const followUpHtml = review.followUps.length
      ? '<div class="client-surface client-surface-followups"><h4>Surfaced follow-ups</h4><ul>' +
          review.followUps.map((item) => '<li>' + escHtml(item) + '</li>').join('') +
        '</ul></div>'
      : '';
    const needsHtml = stats.needsItems.length
      ? '<div class="client-surface client-surface-needs"><h4>Needs Adjustment (' + stats.needs + ')</h4><ul>' +
          stats.needsItems.map((item) => '<li>' + escHtml(item) + '</li>').join('') +
        '</ul></div>'
      : '';
    const unsureHtml = stats.unsureItems.length
      ? '<div class="client-surface client-surface-unsure"><h4>Unsure / Questions (' + stats.unsure + ')</h4><ul>' +
          stats.unsureItems.map((item) => '<li>' + escHtml(item) + '</li>').join('') +
        '</ul></div>'
      : '';
    const answeredHtml = stats.answers.length
      ? '<details class="client-answers-details"><summary>View ' + stats.answers.length + ' client answer' + (stats.answers.length === 1 ? '' : 's') + '</summary><div class="client-answer-list">' +
          stats.answers.map((entry) => '<div class="client-answer"><b>' + escHtml(entry.question) + '</b><span>' + escHtml(entry.answer) + '</span></div>').join('') +
        '</div></details>'
      : '';
    summary.innerHTML =
      '<div class="client-summary-top">' +
        '<div class="client-summary-meta">' +
          '<strong>' + escHtml(review.name || 'Client response') + '</strong>' +
          '<span class="tiny">' +
            (review.updatedAt ? 'Updated ' + escHtml(formatDate(review.updatedAt)) : 'Response loaded') +
            (review.importedAt ? ' · Imported ' + escHtml(formatDate(review.importedAt)) : ' · Not imported yet') +
          '</span>' +
        '</div>' +
        '<div class="client-summary-chips">' + simulatedChip +
          '<span class="chip ' + (awaitingImport ? 'blue' : 'green') + '">' + (awaitingImport ? 'Ready to import' : 'Applied to brief') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="client-stat-grid">' +
        '<div class="client-stat"><b>' + stats.answered + '/' + stats.totalQuestions + '</b><span>Questions answered</span></div>' +
        '<div class="client-stat is-green"><b>' + stats.approved + '</b><span>Approved</span></div>' +
        '<div class="client-stat is-amber"><b>' + stats.needs + '</b><span>Needs Adjustment</span></div>' +
        '<div class="client-stat is-violet"><b>' + stats.unsure + '</b><span>Unsure / Question</span></div>' +
      '</div>' +
      (!snapshotMatches ? '<p class="client-snapshot-note">This response was captured from an earlier snapshot of the questions or deliverables. Importing applies the client’s answers to the current brief where they match.</p>' : '') +
      (stats.needs || stats.unsure ? '<div class="client-surface-row">' + needsHtml + unsureHtml + '</div>' : '') +
      followUpHtml +
      (review.note ? '<div class="client-note"><b>Client note</b><span>' + escHtml(review.note) + '</span></div>' : '') +
      answeredHtml;
  }

  function loadClientCodeRaw(raw, options = {}) {
    const status = $('client-code-status');
    try {
      const decoded = decodeClientPayload(raw);
      if (!state.activeId) {
        const msg = 'Analyse or open a brief before loading a client response.';
        if (status) status.textContent = msg;
        if (!options.silent) showToast(msg);
        return null;
      }
      if (decoded.clientId && decoded.clientId !== state.activeId) {
        const msg = 'That response belongs to a different brief. Open the matching brief before loading it.';
        if (status) status.textContent = msg;
        if (!options.silent) showToast(msg);
        return null;
      }
      const review = normClientReview({
        answers: decoded.review.answers,
        checklist: decoded.review.checklist,
        name: decoded.review.name,
        note: decoded.review.note,
        updatedAt: decoded.review.updatedAt || new Date().toISOString(),
        importedAt: null,
        simulated: decoded.review.simulated,
        followUps: [],
        snapshot: decoded.snapshot,
        clientId: state.activeId
      });
      state.clientReview = review;
      renderClientReviewPanel();
      if (state.activeId) saveCurrentProject();
      const stats = clientReviewStats(review, decoded.snapshot);
      const msg = 'Loaded response' + (review.name ? ' from ' + review.name : '') + ' — ' + stats.answered + ' answer(s), '
        + (stats.approved + stats.needs + stats.unsure) + ' deliverable decision(s). Ready to import.';
      if (status) status.textContent = msg;
      if (!options.silent) showToast('Client response loaded — ready to import');
      return decoded;
    } catch (err) {
      const msg = (err && err.message) || 'Could not read that response code.';
      if (status) status.textContent = msg;
      if (!options.silent) showToast(msg);
      return null;
    }
  }

  function simulateClientResponse(options = {}) {
    if (!state.activeId) {
      if (!options.silent) showToast('Analyse or open a brief first');
      return null;
    }
    const snapshot = currentClientSnapshot();
    const nowIso = new Date().toISOString();
    const answers = {};
    const genericAnswer = 'Confirmed for launch — keep the core scope as listed and phase extras later.';
    snapshot.questions.forEach((question, index) => {
      const match = DEMO_CLIENT_QA.find((entry) => entry.match.test(question));
      answers[index] = match ? match.answer : genericAnswer;
    });
    const decisions = {};
    snapshot.checklist.forEach((_item, index) => { decisions[index] = 'approved'; });
    if (snapshot.checklist.length >= 2) {
      decisions[snapshot.checklist.length >= 3 ? 2 : 1] = 'needs_adjustment';
    }
    if (snapshot.checklist.length >= 5) decisions[3] = 'unsure';
    else if (snapshot.checklist.length === 4) decisions[3] = 'unsure';
    const review = normClientReview({
      answers,
      checklist: decisions,
      name: 'Jordan — demo client',
      note: 'Keep the core booking flow simple for launch and scope multi-branch extras separately.',
      updatedAt: nowIso,
      importedAt: null,
      simulated: true,
      followUps: [],
      snapshot,
      clientId: state.activeId
    });
    state.clientReview = review;
    renderClientReviewPanel();
    if (!options.silent) {
      saveCurrentProject();
      showToast('Simulated client response ready — review it or import');
    }
    return review;
  }

  function applyClientResponses(options = {}) {
    if (!state.activeId) {
      if (!options.silent) showToast('Open a brief before importing client responses');
      return null;
    }
    const review = normClientReview(state.clientReview);
    if (review.clientId && review.clientId !== state.activeId) {
      if (!options.silent) showToast('These client responses belong to a different brief');
      return null;
    }
    if (!hasClientResponses(review)) {
      if (!options.silent) showToast('No client responses to import yet');
      return null;
    }
    if (review.importedAt && review.updatedAt === review.importedAt) {
      if (!options.silent) showToast('These client responses are already applied to the brief');
      return null;
    }
    if (state.revisions.length && state.activeRevIdx !== state.revisions.length - 1) {
      switchRevision(state.revisions.length - 1, { silent: true, noSave: true });
    }
    if (state.revisions.length) syncActiveRevisionSnapshot();
    const snapshot = review.snapshot && (review.snapshot.questions.length || review.snapshot.checklist.length)
      ? review.snapshot
      : currentClientSnapshot();
    const beforeClarity = pct(state.clarityPct);
    const answers = review.answers || {};
    const decisions = review.checklist || {};
    const addedLabels = [];
    const followUps = [];
    let answeredApplied = 0;
    let approvedCount = 0;
    let needsCount = 0;
    let unsureCount = 0;
    let resolvedDelta = 0;

    Object.keys(answers).forEach((key) => {
      const idx = Number(key);
      const answer = String(answers[key] || '').trim();
      if (!Number.isInteger(idx) || idx < 0 || !answer) return;
      const question = String(snapshot.questions[idx] || state.questions[idx] || ('Open question ' + (idx + 1))).trim();
      const line = question.replace(/[.\s]+$/, '') + ' — Client: ' + answer;
      if (!state.confirmed.some((item) => item.toLowerCase() === line.toLowerCase())) {
        state.confirmed.push(line);
        addedLabels.push('Confirmed by client: ' + question);
        resolvedDelta += 1;
      }
      answeredApplied += 1;
      const qi = state.questions.findIndex((item) => item === question || textSimilarity(item, question) >= 0.78);
      if (qi >= 0) state.questions.splice(qi, 1);
    });

    Object.keys(decisions).forEach((key) => {
      const idx = Number(key);
      const status = decisions[key];
      if (!Number.isInteger(idx) || idx < 0 || !status) return;
      const text = String(snapshot.checklist[idx] || (state.checklist[idx] && state.checklist[idx].text) || '').trim()
        || ('Deliverable ' + (idx + 1));
      const ci = state.checklist.findIndex((item) => item.text.trim() === text || textSimilarity(item.text, text) >= 0.78);
      if (status === 'approved') {
        approvedCount += 1;
        if (ci >= 0) state.checklist[ci].done = true;
        else state.checklist.push({ text, done: true });
        const line = 'Client approved deliverable — ' + text;
        if (!state.confirmed.some((item) => item.toLowerCase() === line.toLowerCase())) {
          state.confirmed.push(line);
          addedLabels.push('Approved deliverable: ' + text);
          resolvedDelta += 1;
        }
      } else if (status === 'needs_adjustment') {
        needsCount += 1;
        if (ci >= 0) state.checklist[ci].done = false;
        const missingLine = 'Client requested adjustment — ' + text;
        if (!state.missing.includes(missingLine)) state.missing.push(missingLine);
        const follow = 'Needs Adjustment: ' + text;
        if (!followUps.includes(follow)) followUps.push(follow);
        const q = 'What needs to change for “' + text + '” (scope, design or acceptance criteria)?';
        if (!state.questions.includes(q)) state.questions.push(q);
      } else if (status === 'unsure') {
        unsureCount += 1;
        const follow = 'Unsure / Question: ' + text;
        if (!followUps.includes(follow)) followUps.push(follow);
        const q = 'Client is unsure about “' + text + '” — confirm what is needed, constraints and acceptance criteria.';
        if (!state.questions.includes(q)) state.questions.push(q);
      }
    });

    if (review.note) {
      const noteLine = 'Client note — ' + review.note;
      if (!state.confirmed.some((item) => item.toLowerCase() === noteLine.toLowerCase())) {
        state.confirmed.push(noteLine);
        addedLabels.push('Client note recorded');
      }
    }

    if (resolvedDelta > 0) state.resolvedCount += resolvedDelta;
    recalculateClarity();
    const afterClarity = pct(state.clarityPct);

    const fullyApproved = needsCount === 0 && unsureCount === 0
      && snapshot.questions.every((_q, idx) => String(answers[idx] || '').trim())
      && snapshot.checklist.every((_item, idx) => decisions[idx] === 'approved');
    state.status = fullyApproved ? 'Client Approved' : 'Revised';
    if (els.activeProjectStatus) els.activeProjectStatus.value = state.status;
    if (els.footerStatusBadge) {
      els.footerStatusBadge.textContent = state.status;
      els.footerStatusBadge.className = 'status-pill ' + statusTone(state.status);
    }

    const nowIso = new Date().toISOString();
    const impactNotes = followUps.slice();
    if (needsCount || unsureCount) impactNotes.push(needsCount + ' item(s) need adjustment and ' + unsureCount + ' need clarification before final sign-off.');
    if (review.note) impactNotes.push('Client note: ' + review.note);
    const summary = {
      revisedClarityPct: afterClarity,
      addedOrChanged: addedLabels.slice(0, 10),
      unchanged: ['Client response applied: ' + answeredApplied + ' answers, ' + approvedCount + ' approved deliverables.'],
      impactNotes: impactNotes.length ? impactNotes : ['No adjustments or open follow-ups were flagged by the client.'],
      scopeCreepFlags: []
    };
    state.revisionSummary = summary;
    const nextVersion = 'v' + (state.revisions.length + 1);
    state.revisions.push({
      version: nextVersion,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      brief: currentBriefObject(),
      aiClarityPct: state.aiClarityPct,
      revisionSummary: summary
    });
    state.activeRevIdx = state.revisions.length - 1;
    state.diffFrom = null;
    state.diffTo = 'current';
    if (state.guardrail) state.guardrail.from = null;
    state.clientReview = normClientReview({
      ...review,
      importedAt: nowIso,
      updatedAt: nowIso,
      followUps,
      snapshot,
      clientId: state.activeId
    });

    renderRevisionSummary();
    renderRevisionPills();
    renderAll();
    if (!options.silent) {
      saveCurrentProject();
      showToast('Imported client responses — clarity ' + beforeClarity + ' → ' + afterClarity + ', saved ' + nextVersion
        + (followUps.length ? ' · ' + followUps.length + ' follow-up item' + (followUps.length === 1 ? '' : 's') : ''));
    } else if (options.saveAfter !== false) {
      saveCurrentProject();
    }
    return {
      answers: answeredApplied,
      approved: approvedCount,
      needs: needsCount,
      unsure: unsureCount,
      followUps,
      beforeClarity,
      afterClarity,
      version: nextVersion
    };
  }

  /* ---------- Hackathon demo flow ---------------------------------------- */

  function setDemoStatus(text) {
    const node = $('demo-status');
    if (node) node.textContent = text;
  }

  function setDemoBusy(active, step) {
    DEMO.busy = Boolean(active);
    const helper = $('demo-helper');
    if (helper) helper.classList.toggle('is-busy', Boolean(active));
    document.querySelectorAll('.demo-step').forEach((button) => {
      button.disabled = Boolean(active);
      button.classList.toggle('is-active', Boolean(active) && button.getAttribute('data-demo-step') === step);
    });
  }

  async function demoLoadBrief() {
    showView('workspace');
    resetWorkspace();
    setMode('standard');
    if (els.requestInput) els.requestInput.value = DEMO_SCENARIOS.whatsapp;
    updateCharCount();
    setError('');
    const ok = await analyseWithAI(DEMO_SCENARIOS.whatsapp, true, { allowDemoFallback: true });
    return ok;
  }

  async function runDemoStep(step) {
    if (state.isAnalysing || DEMO.busy) {
      if (state.isAnalysing) showToast('Wait for the current analysis to finish');
      return;
    }
    if (!['load', 'review', 'revision'].includes(step)) return;
    setDemoBusy(true, step);
    try {
      if (step === 'load') {
        setDemoStatus('Step 1/3 · Loading the messy client request…');
        const ok = await demoLoadBrief();
        if (!ok) { setDemoStatus('Step 1 stopped — check the analysis message above, then try again.'); return; }
        const offline = state.modelUsed === 'local-sample';
        setDemoStatus('Step 1 complete · Brief ready' + (offline ? ' (offline sample)' : '') + '. Next: simulate a client review.');
      } else if (step === 'review') {
        if (!state.activeId) {
          setDemoStatus('Step 2/3 · Loading the sample brief first…');
          const ok = await demoLoadBrief();
          if (!ok) { setDemoStatus('Step 2 stopped — the brief could not be loaded. Try step 1 again.'); return; }
        }
        setDemoStatus('Step 2/3 · Simulating client clarifications and deliverable sign-off…');
        simulateClientResponse({ silent: true });
        const result = applyClientResponses({ silent: true });
        if (!result) { setDemoStatus('Step 2 stopped — the simulated response could not be imported.'); return; }
        setDemoStatus('Step 2 complete · Simulated response imported — clarity ' + result.beforeClarity + ' → ' + result.afterClarity
          + ', saved ' + result.version + (result.followUps.length ? ' · ' + result.followUps.length + ' follow-up item(s) surfaced' : '')
          + '. Next: run the follow-up revision.');
        setTimeout(() => {
          $('client-review-panel')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
        }, 180);
      } else if (step === 'revision') {
        if (!state.activeId) {
          setDemoStatus('Step 3/3 · Loading the sample brief first…');
          const ok = await demoLoadBrief();
          if (!ok) { setDemoStatus('Step 3 stopped — the sample brief could not be loaded. Try step 1 again.'); return; }
        }
        setMode('revision');
        if (els.requestInput) els.requestInput.value = DEMO_FOLLOWUP;
        updateCharCount();
        setError('');
        setDemoStatus('Step 3/3 · Running the follow-up revision and scope-creep check…');
        const ok = await analyseWithAI(DEMO_FOLLOWUP, true, { allowDemoFallback: true });
        if (!ok) { setDemoStatus('Step 3 stopped — check the analysis message above, then try again.'); return; }
        const offline = state.modelUsed === 'local-sample';
        setDemoStatus('Step 3 complete · Revision saved' + (offline ? ' (offline sample)' : '')
          + ' with change-order items flagged. Review the version diff and scope guardrail below.');
        setTimeout(() => {
          $('revision-guardrail')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
        }, 220);
      }
    } catch (err) {
      console.error('Demo step failed:', err);
      setDemoStatus('Demo step hit an unexpected error — check the message above and try again.');
    } finally {
      setDemoBusy(false);
    }
  }

  function slugify(value) {
    return String(value || 'brief').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'brief';
  }

  function downloadText(text, filename) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast('Downloaded ' + filename);
  }

  function downloadMarkdown(ctx) {
    downloadText(formatBriefMarkdown(ctx), 'BriefReady-' + slugify(ctx.title) + '.md');
  }

  function previewClientMessage(ctx) {
    openArtifact({
      title: 'Client message',
      sub: 'A ready-to-send summary for ' + (ctx.title || ctx.domain) + '.',
      text: formatClientMessage(ctx),
      filename: 'BriefReady-client-message-' + slugify(ctx.title) + '.md'
    });
  }

  function previewHandoff(ctx) {
    openArtifact({
      title: 'Kickoff handoff',
      sub: 'Everything the delivery team needs to start work.',
      text: formatHandoff(ctx),
      filename: 'BriefReady-handoff-' + slugify(ctx.title) + '.md'
    });
  }

  function downloadProjectsBackup() {
    const all = savedProjects();
    if (all.length === 0) {
      showToast('No briefs to export yet');
      return;
    }
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), preferences, projects: all }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BriefReady-workspace.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast('Workspace exported');
  }

  /* ---------- Workspace mechanics --------------------------------------- */

  function updateUndoRedoButtons() {
    if (els.undoBtn) els.undoBtn.disabled = state.undoStack.length === 0;
    if (els.redoBtn) els.redoBtn.disabled = state.redoStack.length === 0;
  }

  function updateVersionBackButton() {
    const back = $('version-back-latest');
    if (!back) return;
    const show = state.revisions.length > 1
      && Number.isInteger(state.activeRevIdx)
      && state.activeRevIdx >= 0
      && state.activeRevIdx < state.revisions.length - 1;
    back.classList.toggle('hidden', !show);
  }

  function updateRevisionAvailability() {
    const available = Boolean(state.activeId);
    if (els.modeRevisionBtn) els.modeRevisionBtn.disabled = !available;
    if (!available && state.mode === 'revision') setMode('standard');
    updateFollowUpButtons();
    updateVersionBackButton();
  }

  function updateCharCount() {
    if (els.charCount && els.requestInput) {
      els.charCount.textContent = els.requestInput.value.length.toLocaleString() + ' / 20,000';
    }
  }

  function setError(message) {
    if (!els.inputError) return;
    els.inputError.textContent = message || '';
    els.inputError.classList.toggle('hidden', !message);
  }

  function snapshotEditable() {
    return JSON.stringify({
      confirmed: state.confirmed,
      unclear: state.unclear,
      missing: state.missing,
      checklist: state.checklist,
      questions: state.questions,
      resolvedCount: state.resolvedCount
    });
  }

  function pushUndo() {
    state.undoStack.push(snapshotEditable());
    if (state.undoStack.length > 30) state.undoStack.shift();
    state.redoStack = [];
    updateUndoRedoButtons();
  }

  function applySnapshot(jsonStr) {
    const snapshot = JSON.parse(jsonStr);
    state.confirmed = snapshot.confirmed;
    state.unclear = snapshot.unclear;
    state.missing = snapshot.missing;
    state.checklist = snapshot.checklist;
    state.questions = snapshot.questions;
    state.resolvedCount = snapshot.resolvedCount || 0;
    recalculateClarity();
    renderAll();
    saveCurrentProject();
  }

  function setAnalysingState(active) {
    state.isAnalysing = active;
    document.body.classList.toggle('is-analysing', active);
    const wsHero = document.querySelector('.ws-hero');
    if (wsHero) wsHero.classList.toggle('is-analysing', active);
    if (els.analyseBtn) {
      els.analyseBtn.setAttribute('aria-disabled', String(active));
      els.analyseBtn.classList.toggle('is-busy', active);
    }
    if (els.requestInput) {
      els.requestInput.readOnly = active;
      els.requestInput.setAttribute('aria-busy', String(active));
    }
    els.analyseSpinner?.classList.toggle('hidden', !active);
    els.analyseTimer?.classList.toggle('hidden', !active);
    if (els.analyseLabel) {
      els.analyseLabel.textContent = active
        ? (state.mode === 'revision' ? 'Analysing revision…' : 'Analysing…')
        : (state.mode === 'revision' ? 'Analyse Revision' : 'Analyse & Update');
    }

    if (active) {
      if (els.scanContainer) {
        els.scanContainer.innerHTML =
          '<div class="scan-overlay">' +
            '<div class="scan-grid"></div>' +
            '<div class="scan-beam"></div>' +
            '<div class="scan-sheen"></div>' +
            '<span class="scan-corner scan-corner-tl"></span>' +
            '<span class="scan-corner scan-corner-tr"></span>' +
            '<span class="scan-corner scan-corner-bl"></span>' +
            '<span class="scan-corner scan-corner-br"></span>' +
            '<div class="scan-hud" aria-hidden="true">' +
              '<span class="scan-hud-orb"></span>' +
              '<span class="scan-hud-stage">Parsing scope</span>' +
              '<span class="scan-hud-sep"></span>' +
              '<span class="scan-hud-elapsed">0.0s</span>' +
            '</div>' +
            '<span class="scan-tag scan-tag-a">Parsing scope</span>' +
            '<span class="scan-tag scan-tag-b">Mapping gaps</span>' +
            '<span class="scan-tag scan-tag-c">Drafting questions</span>' +
          '</div>';
      }
      const scanStages = state.mode === 'revision'
        ? ['Comparing versions', 'Mapping scope changes', 'Drafting the diff']
        : ['Parsing scope', 'Mapping gaps', 'Drafting questions'];
      const stageNode = els.scanContainer?.querySelector('.scan-hud-stage');
      const hudElapsed = els.scanContainer?.querySelector('.scan-hud-elapsed');
      let lastStage = -1;
      const startedAt = performance.now();
      if (els.analyseTimer) els.analyseTimer.textContent = '0.0s';
      clearInterval(state.timerHandle);
      state.timerHandle = setInterval(() => {
        const seconds = (performance.now() - startedAt) / 1000;
        if (els.analyseTimer) els.analyseTimer.textContent = seconds.toFixed(1) + 's';
        if (hudElapsed) hudElapsed.textContent = seconds.toFixed(1) + 's';
        const stageIndex = seconds < 2.6 ? 0 : seconds < 6.2 ? 1 : 2;
        if (stageNode && stageIndex !== lastStage) {
          lastStage = stageIndex;
          stageNode.textContent = scanStages[stageIndex];
          stageNode.classList.remove('is-flip');
          requestAnimationFrame(() => stageNode.classList.add('is-flip'));
        }
      }, 100);
    } else {
      if (els.scanContainer) els.scanContainer.innerHTML = '';
      if (state.timerHandle) {
        clearInterval(state.timerHandle);
        state.timerHandle = null;
      }
    }
    updateClarityUI();
  }

  function localClarityPct(brief, resolvedCount = 0) {
    const confirmedPts = Math.min(36, (brief.confirmed || []).length * 6);
    const deliverablePts = Math.min(24, (brief.checklist || []).length * 3);
    const donePts = Math.min(10, (brief.checklist || []).filter((item) => item && item.done).length * 2);
    const resolvedPts = Math.min(16, Math.max(0, Number(resolvedCount) || 0) * 4);
    const unclearPenalty = Math.min(20, (brief.unclear || []).length * 4);
    const missingPenalty = Math.min(24, (brief.missing || []).length * 3);
    const questionPenalty = Math.min(10, Math.max(0, (brief.questions || []).length - 2) * 2);
    return clamp(Math.round(26 + confirmedPts + deliverablePts + donePts + resolvedPts - unclearPenalty - missingPenalty - questionPenalty), 5, 100);
  }

  function buildLocalDemoBrief() {
    const confirmed = [
      'Gym business needs an app/website (platform not specified)',
      'Visual direction: "super modern and clean like Nike"',
      'Possible class booking and online payments (client asked "maybe")',
      'Target launch: next month if possible',
      'Budget expectation: "budget-friendly"'
    ];
    const unclear = [
      '"app/website" — native mobile app, responsive web app, or both? Each changes cost and timeline.',
      '"super modern and clean like Nike" — reference style needs concrete examples, brand assets and accessibility expectations.',
      '"maybe users can book classes and pay online?" — booking and payments are unconfirmed; payment provider, refunds and class capacity rules are undefined.',
      '"asap" / "next month" — exact launch date and what must be ready for day one are unknown.',
      '"budget-friendly" — no budget range or payment model is given.'
    ];
    const missing = [
      'Platform decision: iOS, Android, responsive web or both',
      'Class schedule, capacity and booking/cancellation rules',
      'Payment provider, pricing, refunds and tax handling',
      'Member accounts, authentication and staff/admin roles',
      'Notifications and reminder channel (email, SMS, WhatsApp, push)',
      'Content, brand assets and photography ownership',
      'Launch date, acceptance criteria and post-launch support'
    ];
    const quotes = [
      'Need an app/website for my gym business asap.',
      'Should look super modern and clean like Nike, maybe users can book classes and pay online?',
      "Let's launch next month if possible, keep it budget-friendly."
    ];
    const checklist = [
      { text: 'Discovery workshop and confirmed platform decision', done: false },
      { text: 'Brand-aligned design direction and key screens', done: false },
      { text: 'Class schedule and booking flow', done: false },
      { text: 'Online payment or pay-at-studio flow', done: false },
      { text: 'Member accounts and staff admin view', done: false },
      { text: 'Launch QA, handover and training notes', done: false }
    ];
    const questions = [
      'Should this launch as a mobile app, a responsive website, or both?',
      'What are the must-have features for launch: class booking, online payments, memberships, or all three?',
      'Which payment methods and refund/cancellation rules should we support?',
      'What does "budget-friendly" mean in a numeric range we should design within?',
      'Do you have a firm launch date, and which date should we plan around?',
      'Who will manage classes, schedules and member questions after launch?'
    ];
    const brief = { domain: 'Fitness Studio Booking', confirmed, unclear, missing, quotes, checklist, questions };
    brief.clarityPct = localClarityPct(brief, 0);
    return brief;
  }

  function buildLocalRevisionBrief(followUpText) {
    const base = normBrief(currentBriefObject());
    const text = String(followUpText || '');
    const newConfirmed = base.confirmed.map((item) => {
      if (/target launch|next month/i.test(item)) {
        return item.replace(/\s*—.*$/, '') + ' — follow-up keeps the same 6-week deadline';
      }
      return item;
    });
    const additions = [];
    if (/multi-branch|admin role/i.test(text)) additions.push('Multi-branch admin roles and permissions');
    if (/whatsapp/i.test(text)) additions.push('Automated WhatsApp class reminders');
    if (/loyalty/i.test(text)) additions.push('Loyalty points wallet for members');
    if (/zapier|webhook/i.test(text)) additions.push('Zapier webhooks for third-party automation');
    if (!additions.length) additions.push('Additional follow-up requirements from the client update');
    additions.forEach((item) => {
      if (!newConfirmed.some((existing) => existing.toLowerCase() === item.toLowerCase())) newConfirmed.push(item);
    });
    const missing = base.missing.filter((item) => !(/whatsapp/i.test(text) && /notification/i.test(item)));
    const checklist = base.checklist.map((item) => ({ ...item }));
    const addDeliverable = (textValue, pattern) => {
      if (!checklist.some((item) => pattern.test(item.text))) checklist.push({ text: textValue, done: false });
    };
    if (/multi-branch|admin role/i.test(text)) addDeliverable('Multi-branch admin roles and permissions', /multi-branch/i);
    if (/whatsapp/i.test(text)) addDeliverable('Automated WhatsApp class reminders', /whatsapp/i);
    if (/loyalty/i.test(text)) addDeliverable('Loyalty points wallet for members', /loyalty/i);
    if (/zapier|webhook/i.test(text)) addDeliverable('Zapier webhook triggers', /zapier/i);
    const questions = base.questions.slice();
    const brief = {
      domain: base.domain,
      confirmed: newConfirmed,
      unclear: base.unclear.slice(),
      missing,
      quotes: base.quotes.slice(),
      checklist,
      questions
    };
    brief.clarityPct = localClarityPct(brief, state.resolvedCount);
    const revisionSummary = {
      addedOrChanged: additions.slice(),
      unchanged: ['Core class booking flow retained from the previous version'],
      scopeCreepFlags: additions.slice(),
      impactNotes: [
        'New requests arrived without extra timeline or budget — recommend a change order.',
        'WhatsApp reminders and loyalty wallet need provider and reward-rule decisions before build.'
      ],
      revisedClarityPct: brief.clarityPct
    };
    return { brief, revisionSummary };
  }

  function renderAnalysisNotice() {
    const host = $('analysis-status-badges');
    if (!host) return;
    host.innerHTML = '';
    const notice = state.analysisNotice;
    if (!notice) return;
    host.className = 'analysis-badges has-notice tone-' + (notice.tone || 'blue');
    const badge = el('span', 'analysis-badge', notice.label || 'Status');
    host.appendChild(badge);
    if (notice.text) host.appendChild(el('span', 'analysis-notice-text', notice.text));
  }

  function setAnalysisNotice(notice) {
    state.analysisNotice = notice || null;
    renderAnalysisNotice();
  }

  function commitStandardBrief(text, rawBrief, meta = {}) {
    const brief = normBrief(rawBrief);
    const sameRequest = Boolean(state.activeId) && text === state.rawText.trim();
    const targetId = sameRequest
      ? state.activeId
      : ('proj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (sameRequest && state.revisions.length > 0) {
      if (state.activeRevIdx >= 0 && state.activeRevIdx < state.revisions.length) syncActiveRevisionSnapshot();
      const lastIdx = state.revisions.length - 1;
      state.revisions[lastIdx] = {
        ...state.revisions[lastIdx],
        brief,
        aiClarityPct: brief.clarityPct,
        revisionSummary: null,
        savedAt: nowLabel
      };
    } else {
      state.revisions = [];
    }
    state.diffFrom = null;
    state.diffTo = 'current';

    applyBriefToState(text, rawBrief, {
      id: targetId,
      title: sameRequest ? state.title : '',
      status: sameRequest ? state.status : 'Draft',
      aiClarityPct: brief.clarityPct,
      resolvedCount: sameRequest ? state.resolvedCount : 0,
      revisions: state.revisions.length ? state.revisions : undefined,
      provider: meta.provider,
      modelUsed: meta.modelUsed,
      fallbackUsed: Boolean(meta.fallbackUsed),
      clientReview: null,
      guardrail: null,
      preset: state.scopePreset || null
    });

    renderPresetKit();
    return true;
  }

  function commitRevisionBrief(rawBrief, revisionSummary, meta = {}) {
    const brief = normBrief(rawBrief);
    if (state.revisions.length && Number.isInteger(state.activeRevIdx) && state.activeRevIdx >= 0 && state.activeRevIdx < state.revisions.length) {
      syncActiveRevisionSnapshot();
    }
    const nextVersion = 'v' + (state.revisions.length + 1);
    const summary = revisionSummary ? { ...revisionSummary } : null;
    state.revisions.push({
      version: nextVersion,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      brief,
      aiClarityPct: brief.clarityPct,
      revisionSummary: summary
    });
    state.diffFrom = null;
    state.diffTo = 'current';
    if (state.guardrail) state.guardrail.from = null;
    applyBriefToState(state.rawText, brief, {
      id: state.activeId,
      title: state.title,
      status: 'Revised',
      aiClarityPct: brief.clarityPct,
      resolvedCount: state.resolvedCount,
      revisions: state.revisions,
      revisionSummary: summary,
      provider: meta.provider,
      modelUsed: meta.modelUsed,
      fallbackUsed: Boolean(meta.fallbackUsed)
    });
    setMode('standard');
    if (els.requestInput) els.requestInput.value = state.rawText;
    updateCharCount();
    return nextVersion;
  }

  function scrollToClarityPanel() {
    const target = document.querySelector('.ws-main .ws-clarity') || document.querySelector('#view-workspace .ws-clarity') || $('request-card');
    if (!target) return;
    const rail = target.closest('.ws-col-left');
    const stickyRail = rail && getComputedStyle(rail).position === 'sticky';
    if (stickyRail) {
      // Legacy sticky rail fallback: reset rail scroll before bringing the target into view.
      rail.scrollTop = 0;
      const rect = target.getBoundingClientRect();
      if (rect.top < 82 || rect.bottom > window.innerHeight - 8) {
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 104), behavior: preferences.motion ? 'smooth' : 'auto' });
      }
      return;
    }
    target.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
  }

  async function analyseWithAI(rawText, shouldSave = true, options = {}) {
    if (state.isAnalysing) return false;
    const text = rawText.trim();
    setError('');
    if (!text) {
      setError('Enter a project request before analysing.');
      els.requestInput?.focus();
      return false;
    }

    if (currentView !== 'workspace') showView('workspace');
    const projectMeta = collectMetaHints();
    const isRev = state.mode === 'revision' && state.activeId;
    if (isRev && state.revisions.length && state.activeRevIdx !== state.revisions.length - 1) {
      // Follow-ups always build on the newest version.
      switchRevision(state.revisions.length - 1, { silent: true, noSave: true });
    }
    const payload = isRev
      ? {
          mode: 'revision',
          rawText: state.rawText || text,
          followUpText: text,
          existingBrief: currentBriefObject(),
          projectMeta,
          preset: state.scopePreset || null
        }
      : { mode: 'standard', rawText: text, projectMeta, preset: state.scopePreset || null };

    setAnalysingState(true);
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 180000);
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error((data && data.error) || 'Analysis failed (' + response.status + ')');
        error.status = response.status;
        error.attempts = Array.isArray(data && data.attempts) ? data.attempts : [];
        error.rateLimited = Boolean(data && data.rateLimited) || error.attempts.some((entry) => Number(entry && entry.status) === 429);
        throw error;
      }
      if (!data.brief || typeof data.brief !== 'object' || Array.isArray(data.brief)) {
        throw new Error('The AI response did not include a usable brief. Please try again.');
      }

      const attempts = Array.isArray(data.attempts) ? data.attempts : [];
      const rateLimited = Boolean(data.rateLimited) || attempts.some((entry) => Number(entry && entry.status) === 429);
      const notice = data.fallbackUsed
        ? {
            tone: 'amber',
            label: 'Fallback model used',
            text: (rateLimited ? 'Primary model hit a rate limit. ' : 'Primary model was busy or unavailable. ') + 'Completed with ' + data.modelUsed + '.'
          }
        : { tone: 'blue', label: 'Analysed with ' + (data.modelUsed || 'AI model'), text: '' };

      if (isRev) {
        setAnalysisNotice(notice);
        const version = commitRevisionBrief(data.brief, data.revisionSummary || null, {
          provider: data.provider,
          modelUsed: data.modelUsed,
          fallbackUsed: Boolean(data.fallbackUsed)
        });
        showToast('Saved revision ' + version + (data.fallbackUsed ? ' · fallback model' : ''));
      } else {
        setAnalysisNotice(notice);
        commitStandardBrief(text, data.brief, {
          provider: data.provider,
          modelUsed: data.modelUsed,
          fallbackUsed: Boolean(data.fallbackUsed)
        });
        showToast('Brief analysed and saved');
      }

      if (shouldSave) saveCurrentProject();
      setTimeout(scrollToClarityPanel, 180);
      return true;
    } catch (err) {
      const message = err && err.name === 'AbortError'
        ? 'Analysis timed out. Please try again in a moment.'
        : ((err && err.message) || 'Unable to reach the analysis service.');
      if (options.allowDemoFallback) {
        const busy = Boolean(err && (err.name === 'AbortError' || err.status === 503 || err.status === 429)) || /rate|busy|timed out|timeout|fetch|network|unable|failed/i.test(message);
        setAnalysisNotice({
          tone: 'amber',
          label: 'Offline demo brief',
          text: (busy ? 'AI provider unavailable or rate-limited. ' : 'Analysis request failed. ') + 'Loaded the built-in sample brief so the demo can keep going.'
        });
        setError('');
        try {
          if (isRev) {
            const local = buildLocalRevisionBrief(text);
            const version = commitRevisionBrief(local.brief, { ...local.revisionSummary, revisedClarityPct: local.brief.clarityPct }, {
              provider: 'demo-offline',
              modelUsed: 'local-sample',
              fallbackUsed: true
            });
            if (shouldSave) saveCurrentProject();
            setTimeout(scrollToClarityPanel, 180);
            showToast('Saved sample revision ' + version + ' (offline demo)');
            return true;
          }
          const demoBrief = buildLocalDemoBrief();
          commitStandardBrief(text, demoBrief, { provider: 'demo-offline', modelUsed: 'local-sample', fallbackUsed: true });
          if (shouldSave) saveCurrentProject();
          setTimeout(scrollToClarityPanel, 180);
          showToast('Loaded offline demo brief');
          return true;
        } catch (fallbackErr) {
          console.error('Offline demo fallback failed:', fallbackErr);
        }
      }
      const attempts = Array.isArray(err && err.attempts) ? err.attempts : [];
      const rateLimited = Boolean(err && (err.rateLimited || err.status === 429 || attempts.some((entry) => Number(entry && entry.status) === 429)));
      const unreachable = Boolean(err && (err.name === 'TypeError' || /failed to fetch|networkerror|load failed|unable to reach/i.test(message)));
      let notice;
      let friendlyMessage = message;
      if (rateLimited) {
        friendlyMessage = 'The AI provider is rate-limiting requests right now. Wait a few seconds and try again.';
        notice = { tone: 'rose', label: 'Rate limited', text: friendlyMessage };
      } else if (err && err.status === 503) {
        friendlyMessage = 'The AI provider is temporarily busy or timed out. Retry in a moment.';
        notice = { tone: 'amber', label: 'Provider busy', text: friendlyMessage };
      } else if (err && err.name === 'AbortError') {
        friendlyMessage = 'Analysis took too long and was stopped. Try again in a moment.';
        notice = { tone: 'amber', label: 'Timed out', text: friendlyMessage };
      } else if (unreachable) {
        friendlyMessage = 'Cannot reach the analysis server. Check your connection and try again.';
        notice = { tone: 'rose', label: 'Connection problem', text: friendlyMessage };
      } else {
        notice = { tone: 'rose', label: 'Analysis failed', text: message };
      }
      setAnalysisNotice(notice);
      setError(friendlyMessage);
      return false;
    } finally {
      clearTimeout(abortTimer);
      setAnalysingState(false);
    }
  }

  async function checkHealth() {
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data || !data.ok || !data.hasServerApiKey) {
        showServiceBanner('Request analysis is unavailable: the AI provider key is not configured on the server.');
      }
    } catch {
      showServiceBanner('Cannot reach the analysis server. Check your connection and refresh the page.');
    }
  }

  function showServiceBanner(message) {
    if (!els.serviceBanner) return;
    els.serviceBanner.textContent = message;
    els.serviceBanner.classList.remove('hidden');
  }

  function resetWorkspace() {
    setClarityBreakdownOpen(false);
    if (els.requestInput) els.requestInput.value = '';
    updateCharCount();
    setError('');
    setMode('standard');
    applyMetaHints({});
    state.activeId = null;
    state.title = '';
    state.status = 'Draft';
    state.rawText = '';
    state.domain = 'General Website';
    state.aiClarityPct = 0;
    state.clarityPct = 0;
    state.resolvedCount = 0;
    state.confirmed = [];
    state.unclear = [];
    state.missing = [];
    state.quotes = [];
    state.checklist = [];
    state.questions = [];
    state.revisions = [];
    state.activeRevIdx = -1;
    state.revisionSummary = null;
    state.provider = null;
    state.modelUsed = null;
    state.fallbackUsed = false;
    state.analysisNotice = null;
    state.approvedShareToken = null;
    state.scopePreset = null;
    state.guardrail = normGuardrail(null);
    state.clientReview = normClientReview(null);
    state.diffFrom = null;
    state.diffTo = 'current';
    state.scope = normScope(null);
    state.undoStack = [];
    state.redoStack = [];
    exitClientMode(document.body.classList.contains('client-mode'));
    renderAnalysisNotice();
    updateUndoRedoButtons();
    if (els.activeProjectTitle) els.activeProjectTitle.value = '';
    if (els.activeProjectStatus) els.activeProjectStatus.value = 'Draft';
    if (els.footerStatusBadge) {
      els.footerStatusBadge.textContent = 'Draft';
      els.footerStatusBadge.className = 'status-pill blue';
    }
    if (els.detectedTypeBadge) els.detectedTypeBadge.textContent = 'General Website';
    if (els.heroDomainBadge) els.heroDomainBadge.textContent = 'General Website';
    updateRevisionAvailability();
    els.activeToolbar?.classList.add('hidden');
    els.revisionSummaryPanel?.classList.add('hidden');
    $('revision-guardrail')?.classList.add('hidden');
    $('client-review-panel')?.classList.add('hidden');
    els.outputGrid?.classList.add('hidden');
    els.emptyState?.classList.remove('hidden');
    if (els.summaryStats) els.summaryStats.textContent = '0 confirmed • 0 missing • 0 questions';
    renderAll();
    updateClarityUI();
    renderRevisionPills();
    renderHistory();
  }

  /* ---------- Shared project cards -------------------------------------- */

  function projectCard(project, index, detailed) {
    const pctValue = pct(project.clarityPct);
    const version = projectVersion(project);
    const card = el('article', 'project-card' + (detailed ? ' project-card-lg' : ''));

    const main = el('div', 'project-main');
    main.appendChild(el('span', 'project-dot t' + ((index % 5) + 1)));

    const titleWrap = el('div', 'project-title-wrap');
    titleWrap.appendChild(el('span', 'project-title', project.title || 'Untitled brief'));

    const meta = el('div', 'project-meta');
    meta.appendChild(el('span', 'version-chip' + (index === 0 ? ' current' : ''), version));
    meta.appendChild(el('span', 'sep', '•'));
    meta.appendChild(el('span', '', project.domain || 'General'));
    meta.appendChild(el('span', 'sep', '•'));
    meta.appendChild(el('span', '', project.updatedAt ? 'Updated ' + timeAgo(project.updatedAt) : 'Saved ' + (project.savedAt || '')));
    titleWrap.appendChild(meta);

    if (detailed && project.rawText) {
      titleWrap.appendChild(el('p', 'project-snippet', project.rawText));
    }

    const right = el('div', 'project-right');
    right.appendChild(el('span', 'status-pill ' + statusTone(project.status), project.status));
    const score = el('span', 'project-score-wrap');
    score.appendChild(el('span', 'project-score', pctValue + '%'));
    right.appendChild(score);

    main.appendChild(titleWrap);
    main.appendChild(right);
    card.appendChild(main);

    const barRow = el('div', 'project-bar-row');
    const meter = el('div', 'meter thin');
    const fill = el('span');
    fill.style.width = pctValue + '%';
    meter.appendChild(fill);
    barRow.appendChild(meter);
    barRow.appendChild(el('span', 'project-score-label', (project.brief?.checklist?.length || 0) + ' deliverables'));
    card.appendChild(barRow);

    const tags = el('div', 'project-tags');
    tags.appendChild(el('span', 'chip gray', project.domain || 'General'));
    tags.appendChild(el('span', 'chip blue', version));
    const questions = projectQuestions(project).length;
    if (questions) tags.appendChild(el('span', 'chip amber', questions + ' open questions'));
    tags.appendChild(el('span', 'spacer'));

    const actions = el('div', 'project-actions');
    const open = el('button', 'project-open-btn', 'Open');
    open.type = 'button';
    open.addEventListener('click', () => {
      loadSavedProject(project);
      showView('workspace');
    });
    const handoff = el('button', 'project-open-btn', 'View handoff');
    handoff.type = 'button';
    handoff.addEventListener('click', () => previewHandoff(projectContext(project)));
    actions.appendChild(open);
    actions.appendChild(handoff);

    const del = el('button', 'project-del', '×');
    del.type = 'button';
    del.title = 'Delete brief';
    del.setAttribute('aria-label', 'Delete ' + (project.title || 'brief'));
    del.addEventListener('click', (event) => {
      event.stopPropagation();
      removeProject(project.id);
    });
    actions.appendChild(del);

    tags.appendChild(actions);
    card.appendChild(tags);
    return card;
  }

  function emptyCard(title, copy, actionLabel, onAction) {
    const wrap = el('div', 'empty-panel');
    wrap.appendChild(el('span', 'empty-ico', '✧'));
    wrap.appendChild(el('h3', '', title));
    wrap.appendChild(el('p', '', copy));
    if (actionLabel) {
      const button = el('button', 'btn btn-primary btn-sm', actionLabel);
      button.type = 'button';
      button.style.marginTop = '10px';
      button.addEventListener('click', onAction);
      wrap.appendChild(button);
    }
    return wrap;
  }

  /* ---------- Home ------------------------------------------------------- */

  function renderHomeSurface() {
    const all = savedProjects();
    const questions = all.reduce((sum, project) => sum + projectQuestions(project).length, 0);
    const handed = all.filter((project) => project.status === 'Client Approved').length;
    const clarity = all.length
      ? Math.round(all.reduce((sum, project) => sum + pct(project.clarityPct), 0) / all.length)
      : 0;
    const band = clarity >= 80 ? 'Excellent' : clarity >= 70 ? 'Good' : clarity >= 40 ? 'Fair' : all.length ? 'Low' : 'No data';

    setText('home-stat-projects', all.length);
    setText('home-stat-clarity', clarity);
    setText('home-stat-clarity-band', band);
    setText('home-stat-handoff', handed);
    setText('home-stat-questions', questions);
    setText('home-clarity-inline', clarity + '%');
    setText('quick-questions-count', questions);
    setText('sidebar-project-count', all.length);

    const footCopy = $('home-stat-projects-foot');
    if (footCopy) {
      const label = footCopy.querySelector('span');
      if (label) label.textContent = all.length ? all.length + ' saved in your library' : 'No briefs yet';
    }
    const clarityFoot = $('home-stat-clarity-foot');
    if (clarityFoot) {
      clarityFoot.textContent = all.length
        ? (clarity >= preferences.clarityThreshold ? 'Above your clarity threshold' : 'Threshold is ' + preferences.clarityThreshold + '/100')
        : 'Across all saved briefs';
    }
    const handoffFoot = $('home-stat-handoff-foot');
    if (handoffFoot) handoffFoot.textContent = handed ? 'Client approved and handed over' : 'This month • +0';
    const questionsFoot = $('home-stat-questions-foot');
    if (questionsFoot) questionsFoot.textContent = questions ? 'Waiting on a client reply' : 'Nothing pending';

    const name = (AUTH.user && AUTH.user.username ? AUTH.user.username : '').trim();
    setText('home-username', name || 'there');
    setText('home-date', new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));

    const tip = $('home-tip');
    if (tip) {
      if (!all.length) {
        tip.innerHTML = '<b>Tip:</b> Paste a raw client request to generate your first brief.';
      } else {
        const latest = all[0];
        const open = projectQuestions(latest).length;
        const latestClarity = Math.round(Number(latest.clarityPct) || 0);
        tip.innerHTML = open
          ? '<b>Tip:</b> Your latest brief &ldquo;' + escHtml(String(latest.title || 'Untitled').slice(0, 42)) + '&rdquo; has ' + open + ' open question' + (open === 1 ? '' : 's') + ' (clarity ' + latestClarity + '/100).'
          : '<b>Tip:</b> Your latest brief &ldquo;' + escHtml(String(latest.title || 'Untitled').slice(0, 42)) + '&rdquo; has no open questions — review deliverables before exporting.';
      }
    }

    const recent = $('home-recent');
    if (recent) {
      recent.innerHTML = '';
      if (all.length === 0) {
        recent.appendChild(emptyCard(
          'No briefs yet',
          'Start from a client message and your first brief appears here with a live clarity score.',
          'Create your first brief',
          () => startNewBrief()
        ));
      } else {
        all.slice(0, 4).forEach((project, index) => recent.appendChild(projectCard(project, index, false)));
      }
    }

    renderActivity($('home-activity'), all, 4);
  }

  function renderActivity(container, all, limit) {
    if (!container) return;
    container.innerHTML = '';
    if (!all.length) {
      const empty = el('div', 'empty-row', 'Your activity timeline appears once you analyse a brief.');
      container.appendChild(empty);
      return;
    }

    const events = [];
    all.forEach((project) => {
      const versions = Array.isArray(project.revisions) ? project.revisions.length : 0;
      if (versions > 1) {
        events.push({
          tone: 'purple',
          text: 'Saved v' + versions + ' of ' + (project.title || 'a brief'),
          time: project.updatedAt || null,
          diff: versions
        });
      }
      events.push({
        tone: project.status === 'Client Approved' ? 'green' : 'royal',
        text: 'Updated ' + (project.title || 'a brief') + ' — ' + pct(project.clarityPct) + '% clarity',
        time: project.updatedAt || null,
        diff: 0
      });
    });

    events.sort((a, b) => {
      const at = a.time ? new Date(a.time).getTime() : 0;
      const bt = b.time ? new Date(b.time).getTime() : 0;
      return bt - at;
    });

    events.slice(0, limit).forEach((event, index) => {
      const item = el('div', 'activity-item');
      item.appendChild(el('span', 'dot ' + event.tone));
      const body = el('div', 'activity-body');
      body.appendChild(el('p', '', event.text));
      body.appendChild(el('time', '', event.time ? timeAgo(event.time) : 'Recently'));
      item.appendChild(body);
      item.style.setProperty('--i', index);
      container.appendChild(item);
    });
  }

  /* ---------- Projects view --------------------------------------------- */

  function renderProjectsView() {
    const grid = $('projects-grid');
    if (!grid) return;
    const all = savedProjects();
    const avg = all.length ? Math.round(all.reduce((sum, project) => sum + pct(project.clarityPct), 0) / all.length) : 0;
    const questions = all.reduce((sum, project) => sum + projectQuestions(project).length, 0);
    const revisions = all.reduce((sum, project) => sum + (Array.isArray(project.revisions) ? project.revisions.length : 0), 0);

    setText('projects-stat-total', all.length);
    setText('projects-stat-clarity', avg + '%');
    setText('projects-stat-questions', questions);
    setText('projects-stat-revisions', revisions);

    const query = ($('projects-search')?.value || '').trim().toLowerCase();
    const status = $('projects-status')?.value || projectFilter || 'all';
    const filtered = all.filter((project) => {
      if (!matchesStatus(project, status)) return false;
      if (!query) return true;
      return (
        String(project.title || '').toLowerCase().includes(query) ||
        String(project.domain || '').toLowerCase().includes(query) ||
        String(project.rawText || '').toLowerCase().includes(query)
      );
    });

    setText('projects-count', filtered.length === all.length
      ? all.length + ' project' + (all.length === 1 ? '' : 's')
      : filtered.length + ' of ' + all.length + ' projects');

    syncFilterChips(status);
    grid.innerHTML = '';
    if (filtered.length === 0) {
      grid.appendChild(emptyCard(
        all.length ? 'No briefs match that search' : 'Your first brief starts here',
        all.length ? 'Try another keyword, or reset the status filter.' : 'Paste a client request in the workspace and BriefReady builds the six sections for you.',
        all.length ? 'Clear filters' : 'Start a brief',
        () => {
          if (all.length) {
            if ($('projects-search')) $('projects-search').value = '';
            if ($('projects-status')) $('projects-status').value = 'all';
            projectFilter = 'all';
            renderProjectsView();
          } else {
            startNewBrief();
          }
        }
      ));
      return;
    }

    filtered.forEach((project, index) => grid.appendChild(projectCard(project, index, true)));
  }

  function syncFilterChips(status) {
    document.querySelectorAll('#overview-filters .filter-chip[data-filter]').forEach((chip) => {
      const value = chip.getAttribute('data-filter');
      chip.classList.toggle('is-active', value === (status || 'all'));
    });
  }

  /* ---------- Profile --------------------------------------------------- */

  function renderProfileSurface() {
    const user = AUTH.user;
    const all = savedProjects();
    const avg = all.length ? Math.round(all.reduce((sum, project) => sum + pct(project.clarityPct), 0) / all.length) : 0;
    const handed = all.filter((project) => project.status === 'Client Approved').length;
    const revisions = all.reduce((sum, project) => sum + (Array.isArray(project.revisions) ? project.revisions.length : 0), 0);
    const name = (user && user.username) || 'Guest';
    const google = user && String(user.provider || '').toLowerCase().includes('google');

    setText('profile-avatar', initials(name));
    setText('profile-name', name === 'Guest' ? 'Not signed in' : name);
    setText('profile-role', google ? 'Google workspace · BriefReady' : 'Workspace owner · BriefReady');
    setText('profile-email-chip', user ? (user.email || '@' + name) : '@guest');
    setText('profile-created', user ? 'Member since ' + formatDate(user.createdAt) : 'Sign in to see account details');
    setText('profile-login-chip', google ? 'Google account' : 'Username & password');
    setText('profile-stat-projects', all.length);
    setText('profile-stat-clarity', avg + '%');
    setText('profile-stat-team', '1');
    setText('profile-clarity-foot', all.length
      ? (avg >= preferences.clarityThreshold ? 'Above your clarity threshold' : 'Below your ' + preferences.clarityThreshold + ' threshold')
      : 'Save a brief to see your average');
    setText('profile-briefs-count', all.length + ' brief' + (all.length === 1 ? '' : 's'));
    setText('profile-info-username', user ? name : '—');
    setText('profile-info-method', google ? 'Google account' : 'Username & password');
    setText('profile-info-created', user ? formatDate(user.createdAt) : '—');
    setText('profile-info-projects', all.length);
    const emailRow = $('profile-info-email-row');
    if (emailRow) emailRow.classList.toggle('hidden', !(user && user.email));
    setText('profile-info-email', (user && user.email) || '—');
    setText('profile-connected-provider', google ? 'Google · ' + (user.email || name) : 'Username & password');
    const badge = $('profile-connected-badge');
    if (badge) {
      badge.textContent = user ? (google ? 'Connected' : 'Active') : 'Signed out';
      badge.className = 'chip ' + (user ? (google ? 'blue' : 'green') : 'gray');
    }
    setText('profile-plan', 'Free');

    const badges = [
      { label: 'First brief', icon: '✦', earned: all.length >= 1 },
      { label: 'Clarity pro', icon: '◎', earned: all.length > 0 && avg >= 80 },
      { label: 'Revision ready', icon: '⟳', earned: revisions >= 3 },
      { label: 'Shipped it', icon: '▲', earned: handed >= 2 },
      { label: 'Scope slinger', icon: '✧', earned: all.length >= 5 },
      { label: 'Question asker', icon: '?', earned: all.some((project) => projectQuestions(project).length >= 3) }
    ];
    setText('profile-badges-count', badges.filter((item) => item.earned).length + ' earned');
    const badgeWrap = $('profile-badges');
    if (badgeWrap) {
      badgeWrap.innerHTML = '';
      badges.forEach((item) => {
        const chip = el('div', 'badge-item' + (item.earned ? '' : ' locked'));
        chip.appendChild(el('span', 'badge-ico', item.icon));
        const copy = el('span');
        copy.appendChild(document.createTextNode(item.label + ' '));
        copy.appendChild(el('small', '', item.earned ? 'Earned' : 'Locked'));
        chip.appendChild(copy);
        badgeWrap.appendChild(chip);
      });
    }

    const briefWrap = $('profile-briefs');
    if (briefWrap) {
      briefWrap.innerHTML = '';
      if (all.length === 0) {
        briefWrap.appendChild(el('p', 'empty-row', 'No briefs yet — your first one will show up here.'));
      } else {
        all.slice(0, 4).forEach((project) => {
          const card = el('div', 'brief-mini');
          const top = el('div', 'brief-mini-top');
          top.appendChild(el('span', 'version-chip' + (project.id === state.activeId ? ' current' : ''), projectVersion(project)));
          top.appendChild(el('span', 'brief-mini-title', project.title || 'Untitled brief'));
          top.appendChild(el('span', 'status-pill ' + statusTone(project.status), project.status));
          card.appendChild(top);

          const meta = el('div', 'brief-mini-meta');
          const meter = el('div', 'meter thin');
          const fill = el('span');
          fill.style.width = pct(project.clarityPct) + '%';
          meter.appendChild(fill);
          meta.appendChild(meter);
          meta.appendChild(el('span', 'chip gray', pct(project.clarityPct) + '%'));
          card.appendChild(meta);

          const foot = el('div', 'brief-mini-foot');
          foot.appendChild(el('time', '', project.updatedAt ? 'Updated ' + timeAgo(project.updatedAt) : 'Saved ' + (project.savedAt || '')));
          const actions = el('div', 'brief-mini-actions');
          const open = el('button', 'mini-btn', 'Open');
          open.type = 'button';
          open.addEventListener('click', () => {
            loadSavedProject(project);
            showView('workspace');
          });
          const handoff = el('button', 'mini-btn blue', 'Handoff');
          handoff.type = 'button';
          handoff.addEventListener('click', () => previewHandoff(projectContext(project)));
          actions.appendChild(open);
          actions.appendChild(handoff);
          foot.appendChild(actions);
          card.appendChild(foot);
          briefWrap.appendChild(card);
        });
      }
    }

    renderActivity($('profile-activity'), all, 5);
  }

  function renderAccountSurfaces() {
    const user = AUTH.user;
    const name = (user && user.username) || 'Account';
    const google = user && String(user.provider || '').toLowerCase().includes('google');

    setText('account-avatar', initials(name));
    setText('account-username', user ? '@' + name : 'Not signed in');
    setText('account-email', (user && user.email) || (user ? 'No email on file' : '—'));
    setText('account-provider', google ? 'Google account' : 'Username & password');
    setText('account-created', user ? formatDate(user.createdAt) : '—');
    setText('account-projects', savedProjects().length);
    renderSettingsAccount();
    renderSidebarIdentity();
  }

  function renderSettingsAccount() {
    const user = AUTH.user;
    const name = (user && user.username) || 'Account';
    const google = user && String(user.provider || '').toLowerCase().includes('google');
    const all = savedProjects();

    setText('settings-profile-avatar', initials(name));
    setText('settings-profile-name', user ? name : 'Not signed in');
    setText('settings-profile-email', user ? (user.email || '@' + name) : 'Sign in to sync your workspace');
    setText('settings-account-username', user ? '@' + name : '—');
    setText('settings-account-method', google ? 'Google account' : 'Username & password');
    setText('settings-account-created', user ? formatDate(user.createdAt) : '—');
    setText('settings-account-projects', all.length);
    setText('settings-connected-copy', google
      ? 'This workspace signs in with ' + (user.email || 'Google') + '.'
      : user ? 'Add Google sign-in later and keep the same projects.' : 'Sign in with Google to link your identity.');
    const badge = $('settings-connected-badge');
    if (badge) {
      badge.textContent = google ? 'Connected' : user ? 'Password' : 'Not linked';
      badge.className = 'chip ' + (google ? 'blue' : user ? 'green' : 'gray');
    }
    setText('settings-plan-chip', 'Personal');
    setText('settings-profile-personal', user
      ? 'Signed in as @' + name + '. Your name and avatar come from your account.'
      : 'Sign in to personalise your workspace.');
  }

  function renderAppSurface() {
    renderHomeSurface();
    renderProjectsView();
    renderProfileSurface();
    renderAccountSurfaces();
    renderSharePanel();
    renderScopeView();
  }

  /* ==========================================================================
     Upgrade 01 — Shareable client review links & approval portal
     ========================================================================== */

  const escHtml = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const money = (value) => '$' + Math.round(Number(value) || 0).toLocaleString('en-US');

  function shareUrl(token) {
    return location.origin + '/s/' + token;
  }

  function currentShare() {
    if (!state.activeId) return null;
    return SHARE.list.find((item) => item.clientId === state.activeId) || null;
  }

  function buildSharePayload() {
    const reviewed = state.confirmed.filter(Boolean);
    const summarySource = reviewed[0] || state.rawText || '';
    return {
      title: state.title || deriveProjectTitle(state.rawText, state.domain),
      owner: (AUTH.user && AUTH.user.username) || '',
      version: 'v' + Math.max(1, state.revisions.length),
      clarityPct: pct(state.clarityPct),
      domain: state.domain,
      summary: summarySource.replace(/\s+/g, ' ').trim().slice(0, 240),
      timeline: (els.metaTimeline?.value || '').trim(),
      budget: (els.metaBudget?.value || '').trim(),
      confirmed: state.confirmed.slice(0, 40),
      unclear: state.unclear.slice(0, 20),
      missing: state.missing.slice(0, 20),
      quotes: state.quotes.slice(0, 12),
      checklist: state.checklist.filter((item) => item.text).slice(0, 40).map((item) => ({ text: item.text, done: Boolean(item.done) })),
      questions: state.questions.slice(0, 30)
    };
  }

  function shareStatusMeta(share) {
    if (!share) return { label: 'Not published', cls: 'chip gray', key: 'none' };
    if (share.applied) return { label: 'Applied · approved brief ready', cls: 'chip green', key: 'applied' };
    if (share.status === 'approved') return { label: 'Approved', cls: 'chip green', key: 'approved' };
    if (share.status === 'changes_requested') return { label: 'Changes requested', cls: 'chip amber', key: 'changes' };
    return { label: 'Awaiting client', cls: 'chip blue', key: 'pending' };
  }

  function activeBriefIdentity() {
    const open = Boolean(state.activeId);
    const revs = Array.isArray(state.revisions) ? state.revisions.length : 0;
    if (!open) {
      return {
        open: false,
        title: 'No brief open',
        meta: 'Open or analyse a brief to scope its link',
        version: 'v1',
        domain: 'General Website',
        clarity: 0
      };
    }
    const title = (state.title || '').trim() || deriveProjectTitle(state.rawText, state.domain) || 'Untitled brief';
    return {
      open: true,
      title,
      meta: (state.status || 'Draft') + ' · ' + (state.domain || 'General Website') + ' · v' + Math.max(1, revs) + ' · ' + pct(state.clarityPct) + '% clarity',
      version: 'v' + Math.max(1, revs),
      domain: state.domain || 'General Website',
      clarity: pct(state.clarityPct)
    };
  }

  function refreshSharesForActiveBrief() {
    if (!AUTH.user) {
      renderSharePanel();
      return;
    }
    if (SHARE.current && state.activeId && SHARE.current.clientId !== state.activeId) SHARE.current = null;
    loadShares().catch((err) => console.error('Share list failed:', err));
  }

  function renderSharePanel() {
    const panel = $('share-panel');
    if (!panel) return;
    const share = currentShare();
    if (share && state.approvedShareToken === share.token) share.applied = true;
    const meta = shareStatusMeta(share);
    const ident = activeBriefIdentity();
    setText('share-brief-title', ident.title);
    setText('share-brief-meta', ident.meta);
    const briefBox = $('share-brief');
    if (briefBox) {
      briefBox.classList.toggle('is-live', Boolean(share));
      briefBox.classList.toggle('is-approved', Boolean(share && (share.status === 'approved' || share.applied || state.approvedShareToken === share.token)));
      briefBox.classList.toggle('is-pending', Boolean(share && !share.applied && share.status !== 'approved' && share.status !== 'changes_requested'));
      briefBox.classList.toggle('is-changes', Boolean(share && share.status === 'changes_requested'));
    }
    setText('share-brief-scope', !ident.open
      ? 'No brief open'
      : !share
        ? 'No approval link published for this brief yet'
        : share.applied || state.approvedShareToken === share.token
          ? 'Approved response applied to this brief'
          : share.status === 'approved'
            ? 'Approved by client · ready to apply to this brief'
            : share.status === 'changes_requested'
              ? 'Change request received for this brief'
              : 'Link live · awaiting client sign-off');
    const statusChip = $('share-status');
    if (statusChip) {
      statusChip.className = meta.cls;
      statusChip.innerHTML = '<span class="dot"></span> ' + escHtml(meta.label);
    }

    const linkInput = $('share-link');
    if (linkInput) linkInput.value = share ? shareUrl(share.token) : '';
    const copyBtn = $('share-copy');
    const openBtn = $('share-open');
    if (copyBtn) copyBtn.disabled = !share;
    if (openBtn) openBtn.disabled = !share;
    const publishBtn = $('share-publish');
    if (publishBtn) publishBtn.textContent = share ? 'Republish snapshot' : 'Publish link';
    $('share-refresh')?.classList.toggle('hidden', !share);
    $('share-revoke-top')?.classList.toggle('hidden', !share);
    const approvedLink = Boolean(share && (share.status === 'approved' || share.applied || state.approvedShareToken === share.token));
    $('share-delete-top')?.classList.toggle('hidden', !approvedLink);
    $('share-delete-approved')?.classList.toggle('hidden', !approvedLink);

    const sub = $('share-sub');
    if (sub) {
      sub.textContent = share
        ? 'Anyone with this link can read the brief, answer open questions and sign off deliverables — no account needed.'
        : 'Publish a read-only link. Your client can answer open questions and sign off the deliverables without an account.';
    }

    const responseBox = $('share-response');
    const hasResponse = Boolean(share && (share.status === 'approved' || share.status === 'changes_requested' || (share.review && (share.review.name || share.review.note || share.review.approvedAt))));
    if (responseBox) {
      responseBox.classList.toggle('hidden', !hasResponse);
      responseBox.classList.toggle('is-changes', Boolean(share && share.status === 'changes_requested'));
    }

    if (share && hasResponse) {
      const review = share.review && typeof share.review === 'object' ? share.review : {};
      const answers = share.answers && typeof share.answers === 'object' ? share.answers : {};
      const answerKeys = Object.keys(answers);
      const isApproved = share.status === 'approved';
      const title = $('share-response-title');
      if (title) title.textContent = isApproved ? 'Client approved the scope' : 'Client requested changes';
      const time = $('share-response-time');
      if (time) time.textContent = (review.approvedAt || share.updatedAt)
        ? (review.name ? 'Signed by ' + review.name + ' · ' : '') + timeAgo(review.approvedAt || share.updatedAt)
        : '';
      const chip = $('share-response-chip');
      if (chip) {
        chip.className = isApproved ? 'chip green' : 'chip amber';
        chip.textContent = isApproved ? 'Approved' : 'Changes requested';
      }
      const body = $('share-response-body');
      if (body) {
        let html = '';
        if (answerKeys.length) {
          html += answerKeys.map((key) => {
            const question = (share.questions && share.questions[Number(key)]) || (share.payload?.questions || [])[Number(key)] || ('Question ' + (Number(key) + 1));
            return '<div class="share-answer"><b>' + escHtml(question) + '</b>' + escHtml(answers[key]) + '</div>';
          }).join('');
        }
        if (review.note) {
          html += '<div class="share-answer"><b>Client note</b>' + escHtml(review.note) + '</div>';
        }
        if (Array.isArray(review.checklist) && review.checklist.length) {
          const done = review.checklist.filter(Boolean).length;
          html += '<div class="share-answer"><b>Deliverables confirmed</b>' + done + ' of ' + review.checklist.length + ' signed off</div>';
        }
        if (!html) html = '<p class="share-empty">No written answers — the client signed off the checklist only.</p>';
        body.innerHTML = html;
      }
      const applyBtn = $('share-apply');
      if (applyBtn) {
        const applied = share.applied || state.approvedShareToken === share.token;
        applyBtn.classList.toggle('hidden', !isApproved);
        applyBtn.disabled = applied;
        applyBtn.textContent = applied ? '✓ Response applied' : 'Apply response & create v' + (state.revisions.length + 1);
      }
    }

    const history = $('share-history');
    if (history) {
      // Approval links are strictly per brief; never list another brief's links here.
      history.innerHTML = '';
      history.classList.add('hidden');
    }
  }

  async function loadShares() {
    if (!AUTH.user) {
      SHARE.list = [];
      SHARE.current = null;
      renderSharePanel();
      return;
    }
    SHARE.loading = true;
    try {
      const data = await apiRequest('/api/shares');
      SHARE.list = (Array.isArray(data.shares) ? data.shares : []).map((item) => ({
        ...item,
        url: shareUrl(item.token)
      }));
      SHARE.current = state.activeId
        ? SHARE.list.find((item) => item.clientId === state.activeId) || null
        : null;
    } catch (err) {
      console.error('Could not load review links:', err);
    } finally {
      SHARE.loading = false;
      renderSharePanel();
    }
  }

  async function publishShare() {
    if (!AUTH.user) {
      showToast('Sign in to publish a client review link');
      showAuthGate();
      return;
    }
    if (!state.activeId || !state.rawText.trim()) {
      const latest = latestProject();
      if (latest) loadSavedProject(latest, { silent: true });
    }
    if (!state.activeId) {
      showToast('Analyse or open a brief before sharing');
      return;
    }
    const payload = buildSharePayload();
    if (!payload.confirmed.length && !payload.checklist.length && !payload.questions.length) {
      showToast('Add brief content before publishing a review link');
      return;
    }
    const button = $('share-publish');
    const original = button ? button.textContent : '';
    const targetClientId = state.activeId;
    if (button) { button.disabled = true; button.textContent = 'Publishing…'; }
    try {
      const data = await apiRequest('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: targetClientId, payload })
      });
      const record = {
        token: data.token,
        clientId: targetClientId,
        title: payload.title,
        payload,
        status: 'pending',
        answers: {},
        review: {},
        views: 0,
        createdAt: data.createdAt,
        updatedAt: data.createdAt,
        url: shareUrl(data.token)
      };
      SHARE.list = SHARE.list.filter((item) => item.clientId !== record.clientId);
      SHARE.list.unshift(record);
      if (state.activeId === targetClientId) {
        SHARE.current = record;
        renderSharePanel();
        copyText(shareUrl(data.token), 'Client link published and copied');
      } else {
        renderSharePanel();
      }
    } catch (err) {
      console.error('Publish link failed:', err);
      showToast(err.message || 'Could not publish the review link');
    } finally {
      if (button) { button.disabled = false; button.textContent = original; }
      renderSharePanel();
    }
  }

  async function refreshShare() {
    const share = currentShare();
    if (!share) { showToast('Publish a link first'); return; }
    const activeId = state.activeId;
    const token = share.token;
    const button = $('share-refresh');
    if (button) { button.disabled = true; button.textContent = 'Checking…'; }
    try {
      const data = await apiRequest('/api/share/' + token);
      const fresh = data.share || {};
      const target = SHARE.list.find((item) => item.token === token) || share;
      Object.assign(target, {
        status: fresh.status || target.status,
        answers: fresh.answers || {},
        review: fresh.review || {},
        views: Number(fresh.views) || 0,
        updatedAt: fresh.updatedAt || target.updatedAt
      });
      renderSharePanel();
      if (state.activeId !== activeId || SHARE.current?.token !== token) return;
      if (fresh.status === 'approved') showToast('Client approved the scope — apply the response to create v2');
      else if (fresh.status === 'changes_requested') showToast('Client left feedback on the brief');
      else showToast('Client has not responded yet');
    } catch (err) {
      console.error('Refresh response failed:', err);
      showToast(err.message || 'Could not check the client response');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Check response'; }
    }
  }

  function applyShareResponse() {
    const share = currentShare();
    if (!share) { showToast('Publish a link first'); return; }
    if (share.status !== 'approved') { showToast('The client has not approved the scope yet'); return; }
    if (share.applied || state.approvedShareToken === share.token) {
      showToast('This client response is already applied to the brief');
      return;
    }
    if (!state.activeId || state.activeId !== share.clientId) {
      const project = readHistory().find((item) => item.id === share.clientId);
      if (project) loadSavedProject(project, { silent: true });
    }
    if (!state.activeId || state.activeId !== share.clientId) {
      showToast('Open this brief before applying its client response');
      return;
    }
    if (state.revisions.length && state.activeRevIdx !== state.revisions.length - 1) {
      switchRevision(state.revisions.length - 1, { silent: true, noSave: true });
    }
    if (state.revisions.length) syncActiveRevisionSnapshot();
    const answers = share.answers && typeof share.answers === 'object' ? share.answers : {};
    const answerKeys = Object.keys(answers);
    const questions = state.questions.slice();
    const addedRequirements = [];
    answerKeys.forEach((key) => {
      const answer = String(answers[key] || '').trim();
      if (!answer) return;
      const question = questions[Number(key)] || ('Open question ' + (Number(key) + 1));
      const line = question.replace(/[.\s]+$/, '') + ' — ' + answer;
      const exists = state.confirmed.some((item) => item.toLowerCase() === line.toLowerCase());
      if (!exists) { state.confirmed.push(line); addedRequirements.push(line); }
    });
    state.questions = questions.filter((_question, index) => !String(answers[index] || '').trim());
    state.resolvedCount += addedRequirements.length;

    const marks = Array.isArray(share.review?.checklist) ? share.review.checklist : [];
    state.checklist = state.checklist.map((item, index) => ({
      text: item.text,
      done: Boolean(item.done) || Boolean(marks[index])
    }));

    if (share.review?.note) {
      const note = 'Client note — ' + share.review.note;
      if (!state.missing.includes(note)) state.missing.push(note);
    }

    state.status = 'Client Approved';
    if (els.activeProjectStatus) els.activeProjectStatus.value = state.status;
    state.revisionSummary = {
      revisedClarityPct: state.clarityPct,
      addedOrChanged: addedRequirements.map((item) => 'Confirmed by client: ' + item).slice(0, 8),
      unchanged: ['Client signed off the deliverables checklist.'],
      impactNotes: ['Approved via share link ' + share.token.slice(0, 8) + '…']
    };
    recalculateClarity();
    state.revisionSummary.revisedClarityPct = state.clarityPct;
    const nextVersion = 'v' + (state.revisions.length + 1);
    state.revisions.push({
      version: nextVersion,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      brief: currentBriefObject(),
      aiClarityPct: state.aiClarityPct,
      revisionSummary: state.revisionSummary
    });
    state.activeRevIdx = state.revisions.length - 1;
    share.applied = true;
    state.approvedShareToken = share.token;
    renderRevisionPills();
    renderAll();
    saveCurrentProject();
    renderSharePanel();
    showToast('Client response applied — approved ' + nextVersion + ' saved');
  }

  async function revokeShare() {
    const share = currentShare();
    if (!share) return;
    const ok = await askConfirm({
      title: 'Revoke this client link?',
      body: 'The link stops working immediately. Any answers already submitted stay in this workspace.',
      okLabel: 'Revoke link',
      tone: 'primary'
    });
    if (!ok) return;
    if (!state.activeId || currentShare()?.token !== share.token) return;
    try {
      await apiRequest('/api/share/' + share.token, { method: 'DELETE' });
      SHARE.list = SHARE.list.filter((item) => item.token !== share.token);
      if (SHARE.current && SHARE.current.token === share.token) SHARE.current = null;
      renderSharePanel();
      showToast('Client link revoked');
    } catch (err) {
      console.error('Revoke failed:', err);
      showToast(err.message || 'Could not revoke the link');
    }
  }

  async function deleteApprovedShare() {
    const share = currentShare();
    if (!share) {
      showToast('No approval link is attached to this brief');
      return;
    }
    const activeId = state.activeId;
    const token = share.token;
    const ok = await askConfirm({
      title: 'Delete this approved link?',
      body: 'The approved link and its client response are permanently deleted from this brief. The brief content and any applied edits stay exactly as they are.',
      okLabel: 'Delete approved link'
    });
    if (!ok) return;
    if (!state.activeId || state.activeId !== activeId || currentShare()?.token !== token) return;
    const button = $('share-delete-approved');
    const topButton = $('share-delete-top');
    const previousLabel = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Deleting…'; }
    if (topButton) topButton.disabled = true;
    try {
      await apiRequest('/api/share/' + token, { method: 'DELETE' });
      SHARE.list = SHARE.list.filter((item) => item.token !== token);
      if (SHARE.current && SHARE.current.token === token) SHARE.current = null;
      if (state.approvedShareToken === token) {
        state.approvedShareToken = null;
        if (state.activeId === activeId) saveCurrentProject();
      }
      renderSharePanel();
      showToast('Approved link deleted');
    } catch (err) {
      console.error('Delete approved link failed:', err);
      showToast(err.message || 'Could not delete the approved link');
    } finally {
      if (button) { button.disabled = false; button.textContent = previousLabel; }
      if (topButton) topButton.disabled = false;
      renderSharePanel();
    }
  }

  /* ==========================================================================
     Upgrade 02 — Voice & meeting-transcript analyzer
     ========================================================================== */

  const CLIENT_WORDS = /(client|customer|buyer|prospect|founder|owner|ceo|cto|stakeholder|cmo)/i;
  const DEV_WORDS = /(dev|developer|engineer|designer|agency|team|consultant|producer|freelancer|you)/i;
  const REQUIREMENT_WORDS = /(need|needs|must|should|want|wants|require|requires|expected|expect|looking for|would like|can you|could you|we'd like|launch|deadline|budget|by (next|the|end)|before|within)/i;
  const SUGGESTION_WORDS = /(i suggest|we suggest|i recommend|we recommend|we could|i propose|we propose|could use|would cover|phase (one|two|three|1|2|3)|option|alternative|trade-?off|estimate|instead)/i;

  function formatStamp(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function speakerRole(speaker, text) {
    const name = String(speaker || '');
    if (CLIENT_WORDS.test(name)) return 'client';
    if (DEV_WORDS.test(name)) return 'dev';
    if (String(speaker || '').toLowerCase() === 'you') return 'client';
    if (SUGGESTION_WORDS.test(text)) return 'dev';
    if (REQUIREMENT_WORDS.test(text)) return 'client';
    return 'other';
  }

  function cleanTranscriptText(raw) {
    const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (/^WEBVTT/i.test(trimmed)) return;
      if (/^\d+$/.test(trimmed)) return;
      const cue = trimmed.match(/^(\d{1,2}:\d{2}(?::\d{2})?)[,.]\d{3}\s*-->/);
      if (cue) { out.push('[' + cue[1] + ']'); return; }
      out.push(trimmed);
    });
    return out.join('\n');
  }

  function parseTranscript(raw) {
    const text = cleanTranscriptText(raw);
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    const rows = [];
    let pendingStamp = '';
    lines.forEach((line, index) => {
      let rest = line;
      let stamp = '';
      let speaker = '';
      const stampOnly = rest.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?$/);
      if (stampOnly) { pendingStamp = stampOnly[1]; return; }
      const stampMatch = rest.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–—:]?\s*/);
      if (stampMatch) {
        stamp = stampMatch[1];
        rest = rest.slice(stampMatch[0].length);
        pendingStamp = '';
      } else if (pendingStamp) {
        stamp = pendingStamp;
        pendingStamp = '';
      }
      const speakerMatch = rest.match(/^([A-Za-z][A-Za-z .'’_-]{0,30}?)\s*:\s*/);
      if (speakerMatch && !/^https?$/i.test(speakerMatch[1])) {
        speaker = speakerMatch[1].trim();
        rest = rest.slice(speakerMatch[0].length);
      }
      const value = rest.trim();
      if (!value) return;
      let role = speakerRole(speaker, value);
      if (!speaker) speaker = role === 'client' ? 'Client' : role === 'dev' ? 'Developer' : 'Speaker ' + (rows.length + 1);
      if (role === 'other' && stamp) role = 'client';
      rows.push({ stamp, speaker, role, text: value, index });
    });
    return rows;
  }

  function analyzeTranscript(rows) {
    const requirements = [];
    const suggestions = [];
    const constraints = [];
    const questions = [];
    rows.forEach((row) => {
      const text = row.text.replace(/\s+/g, ' ').trim();
      const base = { stamp: row.stamp, speaker: row.speaker, role: row.role, text };
      if (text.includes('?')) {
        questions.push({ ...base, text: text.replace(/^[-•]\s*/, '') });
      }
      if (row.role === 'dev') {
        if (SUGGESTION_WORDS.test(text) || suggestions.length === 0) suggestions.push(base);
        return;
      }
      if (row.role === 'client') {
        requirements.push(base);
        if (/(budget|cost|price|\$|deadline|launch|by |before |week|month|day|timeline|asap|next)/i.test(text)) {
          constraints.push(base);
        }
      }
    });
    const dedupe = (list) => {
      const seen = new Set();
      return list.filter((item) => {
        const key = item.text.toLowerCase().slice(0, 60);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    const stamps = rows.map((row) => row.stamp).filter(Boolean).map((stamp) => {
      const parts = stamp.split(':').map(Number);
      return parts.reduce((total, part) => total * 60 + (Number(part) || 0), 0);
    });
    return {
      rows,
      requirements: dedupe(requirements).slice(0, 12),
      suggestions: dedupe(suggestions).slice(0, 8),
      constraints: dedupe(constraints).slice(0, 8),
      questions: dedupe(questions).slice(0, 8),
      duration: stamps.length ? Math.max(...stamps) : 0,
      speakers: Array.from(new Set(rows.map((row) => row.speaker))).length
    };
  }

  function renderTranscriptResult() {
    const result = TRANSCRIPT.result;
    if (!result) return;
    const stats = $('transcript-stats');
    if (stats) {
      stats.innerHTML = '';
      [
        [result.duration ? formatStamp(result.duration) : '—', 'Call length'],
        [result.speakers, 'Speakers'],
        [result.requirements.length, 'Requirements'],
        [result.suggestions.length, 'Suggestions']
      ].forEach(([value, label]) => {
        const card = el('div', 'tp-stat');
        card.appendChild(el('b', '', value));
        card.appendChild(el('span', '', label));
        stats.appendChild(card);
      });
    }
    const groups = $('transcript-groups');
    if (groups) {
      groups.innerHTML = '';
      const renderGroup = (title, tone, items, empty) => {
        const card = el('div', 'tp-group ' + tone);
        const head = el('h4', '', title);
        card.appendChild(head);
        if (!items.length) {
          card.appendChild(el('p', 'tp-empty', empty));
        } else {
          items.forEach((item) => {
            const row = el('div', 'tp-item');
            const head = el('div', '');
            if (item.stamp) head.appendChild(el('span', 'tp-stamp', item.stamp));
            head.appendChild(document.createTextNode(' ' + item.text));
            row.appendChild(head);
            row.appendChild(el('div', 'tp-quote', '— ' + item.speaker));
            card.appendChild(row);
          });
        }
        groups.appendChild(card);
      };
      renderGroup('Client requirements', 'client', result.requirements, 'No client requirements detected.');
      renderGroup('Developer suggestions', 'dev', result.suggestions, 'No developer suggestions detected.');
      renderGroup('Timeline & budget', 'client', result.constraints, 'No explicit constraints found.');
      renderGroup('Open questions', 'dev', result.questions, 'No open questions detected.');
    }
    const badge = $('transcript-badge');
    if (badge) {
      const total = result.requirements.length + result.suggestions.length;
      badge.className = total ? 'chip green' : 'chip gray';
      badge.textContent = total ? total + ' extracted' : 'No items found';
    }
    const meta = $('transcript-meta');
    if (meta) {
      meta.textContent = result.rows.length + ' lines · ' + (result.duration ? formatStamp(result.duration) + ' call' : 'no timestamps');
    }
    const trace = $('transcript-trace');
    if (trace) {
      trace.textContent = 'Every extracted item keeps its timestamp and speaker. Edit the transcript and re-extract at any time; applying it maps items into the six brief sections.';
    }
    $('transcript-result')?.classList.remove('hidden');
    $('transcript-use')?.classList.toggle('hidden', !(result.requirements.length || result.suggestions.length));
  }

  function extractTranscript() {
    const input = $('transcript-input');
    const raw = input ? input.value : '';
    if (!raw.trim()) {
      showToast('Paste, upload or record a transcript first');
      return;
    }
    const rows = parseTranscript(raw);
    if (!rows.length) {
      showToast('Could not read that transcript — try Speaker: text lines');
      return;
    }
    TRANSCRIPT.rows = rows;
    TRANSCRIPT.result = analyzeTranscript(rows);
    renderTranscriptResult();
    showToast(rows.length + ' lines parsed');
  }

  function applyTranscript() {
    if (!state.activeId) {
      showToast('Analyse a brief first, then map the call into it');
      return;
    }
    const result = TRANSCRIPT.result;
    if (!result) { showToast('Extract the transcript first'); return; }
    let added = 0;
    const confirmLine = (row) => {
      const base = row.text.replace(/\s+/g, ' ').trim();
      if (!base) return;
      const label = base + ' (' + row.speaker + (row.stamp ? ' @ ' + row.stamp : '') + ')';
      if (state.confirmed.some((item) => item.toLowerCase() === label.toLowerCase())) return;
      if (state.confirmed.some((item) => item.toLowerCase().includes(base.toLowerCase().slice(0, 48)))) return;
      state.confirmed.push(label);
      added += 1;
    };
    result.requirements.slice(0, 10).forEach(confirmLine);
    result.suggestions.slice(0, 6).forEach((row) => {
      const label = 'Developer suggestion — ' + row.text + (row.stamp ? ' @ ' + row.stamp : '');
      if (!state.missing.includes(label)) { state.missing.push(label); added += 1; }
    });
    result.questions.slice(0, 6).forEach((row) => {
      const question = 'From the call — ' + row.text.replace(/\?+$/, '');
      if (!state.questions.includes(question)) { state.questions.push(question); added += 1; }
    });
    const quotes = result.rows.slice(0, 24).map((row) => '“' + row.text + '” — ' + row.speaker + (row.stamp ? ' @ ' + row.stamp : ''));
    quotes.forEach((quote) => {
      if (state.quotes.length < 40 && !state.quotes.includes(quote)) state.quotes.push(quote);
    });
    state.resolvedCount += result.questions.length;
    recalculateClarity();
    renderAll();
    saveCurrentProject();
    showToast(added ? added + ' transcript items mapped into the brief' : 'Those items were already in the brief');
    closeVoiceModal();
    setTimeout(() => $('output-grid')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' }), 220);
  }

  function readTranscriptFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const input = $('transcript-input');
      if (input) input.value = cleanTranscriptText(String(reader.result || ''));
      showToast('Transcript loaded — extract to map it');
    };
    reader.onerror = () => showToast('Could not read that file');
    reader.readAsText(file);
  }

  /* ---------- Voice engine: live dictation + audio transcription ---------- */

  const AUDIO_TRANSCRIBE = {
    recorder: null,
    chunks: [],
    stream: null,
    startedAt: 0,
    timer: null,
    busy: false,
    maxMs: 10 * 60 * 1000,
    asr: null,
    modelId: '',
    lang: '',
    ticker: null
  };

  function clockLabel(seconds) {
    const total = Math.max(0, Math.round(seconds));
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function setLiveUI(active) {
    const button = $('transcript-record');
    const label = $('transcript-record-label');
    const dot = $('voice-live-dot');
    const wave = $('voice-wave');
    if (button) {
      button.classList.toggle('is-recording', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (label) label.textContent = active ? 'Stop dictation' : 'Start live dictation';
    if (dot) dot.classList.toggle('is-live', active);
    if (wave) wave.classList.toggle('is-live', active);
  }

  function liveStatus(text) {
    const status = $('transcript-rec-status');
    if (status) status.textContent = text;
  }

  function stopLiveTicker() {
    if (TRANSCRIPT.timer) {
      clearInterval(TRANSCRIPT.timer);
      TRANSCRIPT.timer = null;
    }
  }

  function liveComposedText() {
    const base = TRANSCRIPT.base || '';
    const tail = [TRANSCRIPT.finalText || '', TRANSCRIPT.interim || ''].filter(Boolean).join(' ').trim();
    if (!tail) return base;
    if (!base) return tail;
    const lastChar = base.slice(-1);
    if (lastChar === '\n' || lastChar === ' ') return base + tail;
    if (/[.!?]/.test(lastChar)) return base + ' ' + tail;
    return base + ' ' + tail;
  }

  function liveWordCount() {
    return liveComposedText().trim().split(/\s+/).filter(Boolean).length;
  }

  function appendLiveFinal(chunk) {
    const text = String(chunk || '').replace(/\s+/g, ' ').trim();
    if (!text) return false;
    const prev = TRANSCRIPT.finalText || '';
    if (!prev) TRANSCRIPT.finalText = text;
    else if (/\n$/.test(prev) || /\s$/.test(prev)) TRANSCRIPT.finalText = prev + text;
    else TRANSCRIPT.finalText = prev + ' ' + text;
    TRANSCRIPT.sessionText = true;
    return true;
  }

  function updateLiveStatus() {
    if (!TRANSCRIPT.recording || TRANSCRIPT.stopping || TRANSCRIPT.errorCode) return;
    const seconds = (Date.now() - TRANSCRIPT.startedAt) / 1000;
    liveStatus('Listening… ' + clockLabel(seconds) + ' · ' + liveWordCount() + ' words captured');
  }

  function startLiveTicker() {
    stopLiveTicker();
    TRANSCRIPT.timer = setInterval(updateLiveStatus, 400);
  }

  const VOICE_TIPS = {
    'not-allowed': 'Microphone access is blocked. Click the lock icon in the browser address bar, allow Microphone, then try again.',
    'service-not-allowed': 'The browser speech service is unavailable here.',
    'audio-capture': 'No microphone was found. Plug one in, or record/upload audio below.',
    'network': 'The browser speech service could not be reached.',
    'language-not-supported': 'That language is not supported for live dictation — choose another language or record audio on this device.'
  };

  function renderLiveArea() {
    const area = $('transcript-input');
    if (!area) return;
    const next = liveComposedText();
    if (area.value !== next) area.value = next;
    area.scrollTop = area.scrollHeight;
  }

  function endLiveSession() {
    if (TRANSCRIPT.restartTimer) {
      clearTimeout(TRANSCRIPT.restartTimer);
      TRANSCRIPT.restartTimer = null;
    }
    TRANSCRIPT.recording = false;
    TRANSCRIPT.stopping = false;
    TRANSCRIPT.recognizer = null;
    TRANSCRIPT.interim = '';
    TRANSCRIPT.finalText = '';
    TRANSCRIPT.stopLive = null;
    stopLiveTicker();
    setLiveUI(false);
  }

  function startFallbackRecording(message) {
    if (AUDIO_TRANSCRIBE.busy) return;
    if (AUDIO_TRANSCRIBE.recorder && AUDIO_TRANSCRIBE.recorder.state !== 'inactive') return;
    if (message) liveStatus(message);
    showToast('Switched to on-device recording');
    toggleAudioRecording({ fallback: true });
  }

  function toggleVoiceCapture() {
    const area = $('transcript-input');
    if (!area) return;
    if (TRANSCRIPT.recording) {
      TRANSCRIPT.stopping = true;
      liveStatus('Finishing up…');
      try { TRANSCRIPT.stopLive?.(); } catch { /* ignore */ }
      return;
    }
    if (AUDIO_TRANSCRIBE.recorder && AUDIO_TRANSCRIBE.recorder.state !== 'inactive') {
      showToast('Stop the audio recording below first');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      liveStatus('Live dictation is not available in this browser — recording on this device instead. Tap Stop recording to transcribe.');
      startFallbackRecording();
      return;
    }

    TRANSCRIPT.base = area.value.replace(/\s+$/, '');
    TRANSCRIPT.finalText = '';
    TRANSCRIPT.buffer = [];
    TRANSCRIPT.interim = '';
    TRANSCRIPT.startedAt = Date.now();
    TRANSCRIPT.recording = true;
    TRANSCRIPT.stopping = false;
    TRANSCRIPT.errorCode = '';
    TRANSCRIPT.fallbackWanted = false;
    TRANSCRIPT.sessionText = false;
    TRANSCRIPT.quickEnds = 0;
    TRANSCRIPT.restartTimer = null;
    setLiveUI(true);
    liveStatus('Starting microphone…');
    startLiveTicker();

    let activeStart = Date.now();
    let activeRecognizer = null;
    let finished = false;
    let startFailures = 0;

    const clearRestart = () => {
      if (TRANSCRIPT.restartTimer) {
        clearTimeout(TRANSCRIPT.restartTimer);
        TRANSCRIPT.restartTimer = null;
      }
    };

    let finishTimer = null;

    const finishLive = () => {
      if (finished) return;
      finished = true;
      clearRestart();
      if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
      const errorCode = TRANSCRIPT.errorCode;
      const wantedFallback = TRANSCRIPT.fallbackWanted;
      if (!errorCode && !wantedFallback && TRANSCRIPT.interim) {
        // Keep any interim speech the browser had not finalised before the stop.
        appendLiveFinal(TRANSCRIPT.interim);
        TRANSCRIPT.interim = '';
      }
      if (TRANSCRIPT.finalText) renderLiveArea();
      const captured = Boolean(TRANSCRIPT.sessionText);
      const elapsed = clockLabel((Date.now() - TRANSCRIPT.startedAt) / 1000);
      endLiveSession();
      if (wantedFallback) return;
      if (errorCode) return; // specific error message was already shown
      if (captured) {
        liveStatus('Dictation stopped · ' + elapsed + ' captured — extract to map it.');
        TRANSCRIPT.rows = parseTranscript(area.value);
        TRANSCRIPT.result = analyzeTranscript(TRANSCRIPT.rows);
        renderTranscriptResult();
      } else {
        liveStatus('Dictation stopped — nothing was captured yet. Tap Start live dictation to try again.');
      }
    };

    const triggerFallback = (message) => {
      if (finished) return;
      finished = true;
      if (TRANSCRIPT.interim) {
        appendLiveFinal(TRANSCRIPT.interim);
        TRANSCRIPT.interim = '';
        renderLiveArea();
      }
      TRANSCRIPT.fallbackWanted = true;
      clearRestart();
      try { activeRecognizer?.abort?.(); } catch { /* ignore */ }
      endLiveSession();
      if (message) liveStatus(message);
      startFallbackRecording();
    };

    const spawn = () => {
      if (finished || !TRANSCRIPT.recording || TRANSCRIPT.stopping) return;
      const rec = new SR();
      activeRecognizer = rec;
      TRANSCRIPT.recognizer = rec;
      rec.lang = $('transcript-lang')?.value || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      activeStart = Date.now();

      rec.onstart = () => {
        if (finished) return;
        startFailures = 0;
        liveStatus('Listening… speak now');
      };

      rec.onresult = (event) => {
        if (finished) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = String(result[0]?.transcript || '').trim();
          if (!text) continue;
          if (!result.isFinal) {
            interim += (interim ? ' ' : '') + text;
            continue;
          }
          appendLiveFinal(text);
        }
        if (interim || TRANSCRIPT.sessionText) TRANSCRIPT.quickEnds = 0;
        TRANSCRIPT.interim = interim;
        // Paint every interim result straight into the textarea below, no debounce.
        renderLiveArea();
        updateLiveStatus();
      };

      rec.onerror = (event) => {
        if (finished) return;
        const code = String(event.error || 'unknown');
        if (code === 'no-speech' || code === 'aborted') {
          TRANSCRIPT.errorCode = '';
          return; // onend will restart quietly
        }
        TRANSCRIPT.errorCode = code;
        if (code === 'not-allowed' || code === 'audio-capture') {
          liveStatus(VOICE_TIPS[code]);
          showToast(code === 'not-allowed' ? 'Microphone access was blocked' : 'No microphone found');
          TRANSCRIPT.stopping = true;
          // Some browsers skip onend after a permission failure — make sure the UI resets.
          if (finishTimer) clearTimeout(finishTimer);
          finishTimer = setTimeout(() => { if (!finished) finishLive(); }, 700);
          return;
        }
        if (code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported') {
          triggerFallback('Live speech service is unavailable — switched to on-device recording. Tap Stop recording when done.');
          return;
        }
        liveStatus(VOICE_TIPS[code] || ('Dictation error: ' + code + '. Check your microphone or use “Record audio” below.'));
        TRANSCRIPT.stopping = true;
        if (finishTimer) clearTimeout(finishTimer);
        finishTimer = setTimeout(() => { if (!finished) finishLive(); }, 700);
      };

      rec.onend = () => {
        if (activeRecognizer !== rec) return;
        activeRecognizer = null;
        if (TRANSCRIPT.recognizer === rec) TRANSCRIPT.recognizer = null;
        if (finished || !TRANSCRIPT.recording) return;
        if (TRANSCRIPT.stopping || TRANSCRIPT.errorCode) {
          finishLive();
          return;
        }
        // Browsers often end a single utterance after a pause. Restart for long notes.
        const quick = !TRANSCRIPT.sessionText && (Date.now() - activeStart) < 1400;
        if (quick) {
          TRANSCRIPT.quickEnds += 1;
          if (TRANSCRIPT.quickEnds >= 2) {
            triggerFallback('Live speech service did not return audio — switched to on-device recording. Tap Stop recording when done.');
            return;
          }
        } else {
          TRANSCRIPT.quickEnds = 0;
        }
        clearRestart();
        TRANSCRIPT.restartTimer = setTimeout(() => {
          TRANSCRIPT.restartTimer = null;
          if (finished || !TRANSCRIPT.recording || TRANSCRIPT.stopping) return;
          spawn();
        }, 80);
      };

      try {
        rec.start();
      } catch {
        startFailures += 1;
        if (startFailures >= 3) {
          liveStatus('Could not start live dictation. Check your microphone or use “Record audio” below.');
          showToast('Could not start live dictation');
          TRANSCRIPT.errorCode = 'start-failed';
          finishLive();
          return;
        }
        clearRestart();
        TRANSCRIPT.restartTimer = setTimeout(() => {
          TRANSCRIPT.restartTimer = null;
          if (!finished && TRANSCRIPT.recording && !TRANSCRIPT.stopping) spawn();
        }, 140);
      }
    };

    TRANSCRIPT.stopLive = () => {
      TRANSCRIPT.stopping = true;
      clearRestart();
      try { activeRecognizer?.stop(); } catch { /* ignore */ }
      if (!activeRecognizer) finishLive();
    };

    spawn();
    showToast('Listening — speak the client request');
  }

  function setAudioStatus(text) {
    const status = $('transcript-audio-status');
    if (status) status.textContent = text;
  }

  function setAudioProgress(fraction) {
    const wrap = $('transcript-audio-progress');
    const bar = $('transcript-audio-progress-bar');
    if (!wrap || !bar) return;
    const pct = Math.max(0, Math.min(100, Math.round((Number(fraction) || 0) * 100)));
    wrap.classList.toggle('hidden', pct <= 0 || pct >= 100);
    bar.style.width = pct + '%';
  }

  const WHISPER_CDNS = [
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1',
    'https://esm.sh/@huggingface/transformers@3.8.1'
  ];
  let whisperLoader = null;

  async function importTransformers() {
    let lastError = null;
    for (let i = 0; i < WHISPER_CDNS.length; i += 1) {
      try {
        const mod = await import(WHISPER_CDNS[i]);
        if (mod && typeof mod.pipeline === 'function') return mod;
        throw new Error('Transformers module is incomplete');
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('Could not load the speech model library');
  }

  function whisperLanguage() {
    const selected = $('transcript-lang')?.value || 'en-US';
    return { code: String(selected).slice(0, 2).toLowerCase(), english: /^en/i.test(selected) };
  }

  function whisperModelFor(english) {
    return english ? 'Xenova/whisper-tiny.en' : 'Xenova/whisper-tiny';
  }

  async function loadWhisper(onProgress) {
    const { english } = whisperLanguage();
    const modelId = whisperModelFor(english);
    if (AUDIO_TRANSCRIBE.asr && AUDIO_TRANSCRIBE.modelId === modelId) return AUDIO_TRANSCRIBE.asr;
    if (whisperLoader && AUDIO_TRANSCRIBE.pendingModelId === modelId) {
      await whisperLoader;
      return AUDIO_TRANSCRIBE.asr;
    }

    AUDIO_TRANSCRIBE.pendingModelId = modelId;
    whisperLoader = (async () => {
      setAudioStatus('Loading the on-device speech model — first run only…');
      const mod = await importTransformers();
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;
      if (mod.env.backends?.onnx?.wasm) {
        // Single-threaded fallback is the most reliable across hosts and browsers.
        try { mod.env.backends.onnx.wasm.numThreads = 1; } catch { /* ignore */ }
      }
      const asr = await mod.pipeline('automatic-speech-recognition', modelId, {
        dtype: 'q8',
        progress_callback: (event) => {
          if (!event || event.status !== 'progress') return;
          if (!event.file || !/\.onnx$/i.test(event.file)) return;
          const ratio = Number(event.progress) || 0;
          if (ratio > 0) onProgress(Math.min(0.95, ratio / 100));
        }
      });
      AUDIO_TRANSCRIBE.asr = asr;
      AUDIO_TRANSCRIBE.modelId = modelId;
      return asr;
    })().catch((err) => {
      whisperLoader = null;
      AUDIO_TRANSCRIBE.pendingModelId = '';
      throw err;
    });

    await whisperLoader;
    AUDIO_TRANSCRIBE.pendingModelId = '';
    return AUDIO_TRANSCRIBE.asr;
  }

  async function decodeAudioToMono(blob) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx || !Offline) throw new Error('This browser cannot decode audio. Upload a text transcript instead.');
    const raw = await blob.arrayBuffer();
    if (!raw || !raw.byteLength) throw new Error('That recording was empty — try again.');

    const decodeWith = (ctx) => new Promise((resolve, reject) => {
      let settled = false;
      const ok = (buf) => { if (!settled) { settled = true; resolve(buf); } };
      const fail = (err) => { if (!settled) { settled = true; reject(err || new Error('Audio decode failed')); } };
      try {
        const maybe = ctx.decodeAudioData(raw.slice(0), ok, fail);
        if (maybe && typeof maybe.then === 'function') maybe.then(ok, fail);
      } catch (err) {
        fail(err);
      }
    });

    let decoded;
    let fallbackCtx = null;
    try {
      let decodeCtx = null;
      try { decodeCtx = new Offline(1, 48000, 48000); } catch { decodeCtx = null; }
      if (!decodeCtx) {
        fallbackCtx = new Ctx();
        decodeCtx = fallbackCtx;
      }
      decoded = await decodeWith(decodeCtx);
    } catch {
      throw new Error('That file could not be decoded. Try MP3, WAV, M4A, OGG or WebM.');
    } finally {
      try { fallbackCtx?.close?.(); } catch { /* ignore */ }
    }
    if (!decoded || !decoded.duration) throw new Error('That file has no readable audio.');

    const rate = 16000;
    const offline = new Offline(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    return { duration: decoded.duration, samples: rendered.getChannelData(0), rate };
  }

  function insertTranscribedText(text) {
    const area = $('transcript-input');
    if (!area) return;
    const existing = area.value.trim();
    area.value = existing ? existing + '\n' + text : text;
    area.scrollTop = 0;
  }

  function stopTranscribeTicker() {
    if (AUDIO_TRANSCRIBE.ticker) {
      clearInterval(AUDIO_TRANSCRIBE.ticker);
      AUDIO_TRANSCRIBE.ticker = null;
    }
  }

  async function transcribeAudioBlob(blob) {
    if (AUDIO_TRANSCRIBE.busy) return;
    if (!blob || !blob.size) {
      setAudioStatus('That recording was empty — try again.');
      return;
    }
    if (blob.size > 26 * 1024 * 1024) {
      setAudioStatus('That file is too large. Keep audio under 10 minutes.');
      return;
    }

    AUDIO_TRANSCRIBE.busy = true;
    const recordBtn = $('transcript-audio-record');
    const recordLabel = $('transcript-audio-record-label');
    if (recordBtn) recordBtn.disabled = true;
    if (recordLabel) recordLabel.textContent = 'Transcribing…';
    setAudioProgress(0.02);
    setAudioStatus('Reading the audio…');

    try {
      const { duration, samples } = await decodeAudioToMono(blob);
      if (duration > 600) throw new Error('Keep clips under 10 minutes — split longer calls and transcribe each part.');
      if (!samples.length) throw new Error('That recording had no readable audio.');

      setAudioProgress(0.06);
      const asr = await loadWhisper((fraction) => {
        setAudioProgress(0.06 + fraction * 0.34);
        setAudioStatus('Downloading the speech model — ' + Math.round(fraction * 100) + '% (first run only)…');
      });

      setAudioProgress(0.45);
      setAudioStatus('Transcribing ' + clockLabel(duration) + ' of audio on this device…');
      let shown = 45;
      stopTranscribeTicker();
      AUDIO_TRANSCRIBE.ticker = setInterval(() => {
        shown = Math.min(93, shown + 1);
        setAudioProgress(shown / 100);
        setAudioStatus('Transcribing ' + clockLabel(duration) + ' of audio on this device…');
      }, 700);

      const { code, english } = whisperLanguage();
      const options = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true };
      if (!english) {
        options.language = code;
        options.task = 'transcribe';
      }
      const result = await asr(samples, options);
      stopTranscribeTicker();

      const pieces = Array.isArray(result?.chunks) && result.chunks.length
        ? result.chunks
        : [{ text: result?.text, timestamp: [0, duration] }];
      const lines = [];
      pieces.forEach((piece) => {
        const text = String(piece?.text || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const start = Array.isArray(piece.timestamp) ? Number(piece.timestamp[0]) || 0 : 0;
        const role = speakerRole('', text);
        const speaker = role === 'dev' ? 'Developer' : role === 'client' ? 'Client' : 'Speaker';
        lines.push('[' + formatStamp(start) + '] ' + speaker + ': ' + text);
      });

      if (!lines.length) {
        setAudioProgress(0);
        setAudioStatus('No speech detected in that audio. Try again closer to the microphone.');
        showToast('No speech detected in that audio');
        return;
      }

      insertTranscribedText(lines.join('\n'));
      setAudioProgress(1);
      setTimeout(() => setAudioProgress(0), 900);
      setAudioStatus('Transcribed ' + clockLabel(duration) + ' · review the text, then extract.');
      showToast('Audio transcribed — review the text');
      extractTranscript();
    } catch (err) {
      stopTranscribeTicker();
      setAudioProgress(0);
      const rawMessage = String(err?.message || '');
      const modelLoadFailure = err?.name === 'TypeError' || /Failed to fetch|dynamically imported|import|fetch|network|onnx|wasm|CORS|model file|huggingface|incomplete/i.test(rawMessage);
      const message = modelLoadFailure
        ? 'The on-device speech model could not load. Check your connection, or use live dictation / upload a text transcript.'
        : (rawMessage || 'Could not transcribe that audio.');
      setAudioStatus(message);
      showToast(message);
    } finally {
      stopTranscribeTicker();
      AUDIO_TRANSCRIBE.busy = false;
      if (recordBtn) recordBtn.disabled = false;
      if (recordLabel) recordLabel.textContent = 'Record audio';
      if (recordBtn) recordBtn.classList.remove('is-recording');
    }
  }

  async function transcribeAudioFile(file) {
    if (!file) return;
    if (/^text\//i.test(file.type) || /\.(txt|vtt|srt|md)$/i.test(file.name)) {
      readTranscriptFile(file);
      return;
    }
    await transcribeAudioBlob(file);
  }

  async function toggleAudioRecording(options = {}) {
    if (AUDIO_TRANSCRIBE.recorder && AUDIO_TRANSCRIBE.recorder.state !== 'inactive') {
      AUDIO_TRANSCRIBE.recorder.stop();
      return;
    }
    if (AUDIO_TRANSCRIBE.busy) return;

    // Only one microphone consumer at a time.
    if (TRANSCRIPT.recording) {
      TRANSCRIPT.stopping = true;
      try { TRANSCRIPT.stopLive?.(); } catch { /* ignore */ }
    }

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setAudioStatus('This browser cannot record audio — upload an audio file instead.');
      showToast('Recording is not supported in this browser');
      return;
    }

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
        .find((type) => window.MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      AUDIO_TRANSCRIBE.stream = stream;
      AUDIO_TRANSCRIBE.chunks = [];
      AUDIO_TRANSCRIBE.recorder = recorder;
      AUDIO_TRANSCRIBE.startedAt = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) AUDIO_TRANSCRIBE.chunks.push(event.data);
      };
      recorder.onerror = () => {
        clearInterval(AUDIO_TRANSCRIBE.timer);
        AUDIO_TRANSCRIBE.timer = null;
        stream?.getTracks().forEach((track) => track.stop());
        AUDIO_TRANSCRIBE.recorder = null;
        AUDIO_TRANSCRIBE.chunks = [];
        const btn = $('transcript-audio-record');
        const label = $('transcript-audio-record-label');
        if (btn) btn.classList.remove('is-recording');
        if (label) label.textContent = 'Record audio';
        setAudioStatus('Recording failed — check your microphone and try again.');
        showToast('Recording failed');
      };
      recorder.onstop = async () => {
        clearInterval(AUDIO_TRANSCRIBE.timer);
        AUDIO_TRANSCRIBE.timer = null;
        stream?.getTracks().forEach((track) => track.stop());
        const blob = new Blob(AUDIO_TRANSCRIBE.chunks, { type: mime || 'audio/webm' });
        AUDIO_TRANSCRIBE.recorder = null;
        AUDIO_TRANSCRIBE.chunks = [];
        const btn = $('transcript-audio-record');
        const label = $('transcript-audio-record-label');
        if (btn) btn.classList.remove('is-recording');
        if (label) label.textContent = 'Record audio';
        if (blob.size) {
          if (options.fallback) liveStatus('Recording finished — transcribing on this device below.');
          await transcribeAudioBlob(blob);
        } else {
          setAudioStatus('Nothing was recorded — check your microphone.');
          if (options.fallback) liveStatus('Nothing was recorded — check your microphone or upload audio below.');
        }
      };

      recorder.start(1000);
      const btn = $('transcript-audio-record');
      const label = $('transcript-audio-record-label');
      if (btn) btn.classList.add('is-recording');
      if (label) label.textContent = 'Stop recording';
      setAudioStatus(options.fallback
        ? 'Recording on this device… tap Stop recording when you are done.'
        : 'Recording… tap stop when you are done.');
      clearInterval(AUDIO_TRANSCRIBE.timer);
      AUDIO_TRANSCRIBE.timer = setInterval(() => {
        const seconds = (Date.now() - AUDIO_TRANSCRIBE.startedAt) / 1000;
        setAudioStatus((options.fallback ? 'Recording on this device… ' : 'Recording… ') + clockLabel(seconds) + ' · tap stop when you are done.');
        if (Date.now() - AUDIO_TRANSCRIBE.startedAt > AUDIO_TRANSCRIBE.maxMs) {
          recorder.stop();
        }
      }, 500);
    } catch (err) {
      try { stream?.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
      const name = String(err?.name || '');
      const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
      const missing = name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError';
      const message = denied
        ? 'Microphone access was blocked. Allow it in the browser, or upload an audio file.'
        : missing
          ? 'No microphone was found. Plug one in, or upload an audio file.'
          : name === 'NotReadableError'
            ? 'The microphone is busy in another app. Close it and try again, or upload an audio file.'
            : 'Could not start recording. Check your microphone, or upload an audio file.';
      setAudioStatus(message);
      showToast(denied ? 'Microphone access was blocked' : missing ? 'No microphone found' : 'Could not start recording');
      if (options.fallback) liveStatus(message + ' You can still upload an audio file below.');
    }
  }

  /* ==========================================================================
     Upgrade 03 — Interactive scope simulator & proposal export
     ========================================================================== */

  function normScope(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const team = clamp(Math.round(Number(src.team) || 2), 1, 6);
    const rate = clamp(Math.round((Number(src.rate) || 1800) / 100) * 100, 600, 4000);
    const polish = ['essential', 'standard', 'premium'].includes(src.polish) ? src.polish : 'standard';
    const on = Array.isArray(src.on) ? src.on.filter((key) => typeof key === 'string').slice(0, 80) : null;
    const signed = [0, 1, 2].map((index) => Boolean(Array.isArray(src.signed) ? src.signed[index] : false));
    return { team, rate, polish, on, signed };
  }

  function scopeItems() {
    const deliverables = state.checklist
      .filter((item) => item && item.text)
      .map((item, index) => ({
        key: 'dl-' + index,
        label: item.text,
        desc: item.done ? 'Already confirmed' : 'Deliverable from the brief',
        weeks: 0.8 + Math.min(0.9, String(item.text).length / 90),
        cost: 0.35,
        kind: 'deliverable',
        done: Boolean(item.done)
      }));
    const catalog = SCOPE_CATALOG.map((feature) => ({ ...feature, kind: 'feature', done: false }));
    return deliverables.concat(catalog);
  }

  function scopeOnSet() {
    if (!Array.isArray(state.scope.on)) {
      const items = scopeItems();
      if (!items.length) return new Set();
      state.scope.on = items.filter((item) => item.kind === 'deliverable').map((item) => item.key);
    }
    return new Set(state.scope.on);
  }

  function normalizePolish(value) {
    return value === 'premium' ? 'premium' : value === 'essential' ? 'essential' : 'standard';
  }

  function computeScope() {
    const items = scopeItems();
    const on = scopeOnSet();
    const enabled = items.filter((item) => on.has(item.key));
    const deliverableCount = items.filter((item) => item.kind === 'deliverable').length;
    const baseline = enabled.length === deliverableCount && !enabled.some((item) => item.kind === 'feature');

    const baseWeeks = items.length ? 2.4 : 0;
    const featureWeeks = enabled.reduce((total, item) => total + item.weeks, 0);
    const polish = normalizePolish(state.scope.polish);
    const polishMultiplier = polish === 'premium' ? 1.16 : polish === 'essential' ? 0.9 : 1;
    const polishWeeks = polish === 'premium' ? 1 : polish === 'essential' ? 0 : 0.4;
    const effort = Math.max(items.length ? 1.4 : 0, (baseWeeks + featureWeeks + polishWeeks) * polishMultiplier);
    const team = clamp(Number(state.scope.team) || 2, 1, 6);
    const calendarWeeks = items.length ? Math.max(1, Math.ceil(effort / team)) : 0;
    const rate = clamp(Number(state.scope.rate) || 1800, 600, 4000);
    const weeklyBurn = team * rate;
    const clarity = pct(state.clarityPct);
    const riskPct = clarity >= 70 ? 8 : clarity >= 40 ? 18 : 30;
    const baseCost = effort * rate;
    const budget = baseCost * (1 + riskPct / 100);
    const budgetLow = baseCost * 0.94;
    const budgetHigh = baseCost * (1 + riskPct / 100 + 0.12);

    const phasesMeta = [
      { key: 'mvp', name: 'MVP', goal: 'Core flow, usable end to end' },
      { key: 'beta', name: 'Beta', goal: 'Polish, feedback and hardening' },
      { key: 'launch', name: 'Launch', goal: 'Go-live, handover and support' }
    ];
    const cutA = 0.46;
    const cutB = 0.78;
    const totalWeight = enabled.reduce((total, item) => total + item.weeks, 0) || 1;
    const groups = [[], [], []];
    let acc = 0;
    enabled.forEach((item) => {
      const mid = (acc + item.weeks / 2) / totalWeight;
      acc += item.weeks;
      if (mid <= cutA) groups[0].push(item);
      else if (mid <= cutB) groups[1].push(item);
      else groups[2].push(item);
    });
    const phases = phasesMeta.map((meta, index) => {
      const phaseWeeks = groups[index].reduce((total, item) => total + item.weeks, 0) * polishMultiplier;
      const weeks = phaseWeeks ? Math.max(1, Math.ceil(phaseWeeks / team)) : 0;
      return {
        ...meta,
        items: groups[index],
        weeks,
        cost: weeks * weeklyBurn,
        signed: Boolean(state.scope.signed[index])
      };
    });

    return {
      items,
      enabled,
      phases,
      effort,
      calendarWeeks,
      team,
      rate,
      weeklyBurn,
      clarity,
      riskPct,
      budget,
      budgetLow,
      budgetHigh,
      baseline,
      polish
    };
  }

  function renderScopeView() {
    const toggles = $('scope-toggles');
    if (!toggles) return;
    const model = computeScope();
    const scope = state.scope;

    const teamInput = $('scope-team');
    const rateInput = $('scope-rate');
    const polishInput = $('scope-polish');
    if (teamInput) teamInput.value = scope.team;
    if (rateInput) rateInput.value = scope.rate;
    if (polishInput) polishInput.value = model.polish;
    const paintRange = (input) => {
      if (!input) return;
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 100;
      const value = Number(input.value) || 0;
      const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
      input.style.setProperty('--scope-fill', clamp(fill, 0, 100).toFixed(1) + '%');
    };
    paintRange(teamInput);
    paintRange(rateInput);
    setText('scope-team-val', scope.team);
    setText('scope-rate-val', money(scope.rate));
    document.querySelectorAll('#scope-quick [data-scope-quick]').forEach((btn) => {
      const kind = btn.getAttribute('data-scope-quick');
      const active = kind === 'lean'
        ? (scope.team === 1 && scope.rate === 1200 && model.polish === 'essential')
        : kind === 'balanced'
          ? (scope.team === 2 && scope.rate === 1800 && model.polish === 'standard')
          : kind === 'scale'
            ? (scope.team === 4 && scope.rate === 2600 && model.polish === 'premium')
            : false;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    setText('scope-project-chip', state.title ? state.title.slice(0, 38) : (state.activeId ? 'Untitled brief' : 'No brief open'));
    setText('scope-clarity-chip', 'Clarity ' + model.clarity + '/100');

    const deltaChip = $('scope-delta-chip');
    if (deltaChip) {
      const selectedFeatures = model.enabled.filter((item) => item.kind === 'feature').length;
      const missingDeliverables = Math.max(0, model.items.filter((item) => item.kind === 'deliverable').length - model.enabled.filter((item) => item.kind === 'deliverable').length);
      if (!model.enabled.length) {
        deltaChip.className = 'chip gray';
        deltaChip.textContent = 'Empty scope';
      } else if (selectedFeatures || missingDeliverables) {
        deltaChip.className = 'chip purple';
        deltaChip.textContent = (selectedFeatures ? '+' + selectedFeatures + ' option' + (selectedFeatures === 1 ? '' : 's') : '') +
          (selectedFeatures && missingDeliverables ? ' · ' : '') +
          (missingDeliverables ? '−' + missingDeliverables + ' deliverable' + (missingDeliverables === 1 ? '' : 's') : '');
      } else {
        deltaChip.className = 'chip green';
        deltaChip.textContent = 'Baseline';
      }
    }

    const on = new Set(model.enabled.map((item) => item.key));
    toggles.innerHTML = '';
    if (!model.items.length) {
      toggles.appendChild(el('p', 'share-empty', 'Analyse a brief to load its deliverables, then toggle optional features here.'));
    } else {
      model.items.forEach((item) => {
        const wrap = el('label', 'scope-toggle' + (on.has(item.key) ? ' is-on' : ''));
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = on.has(item.key);
        input.setAttribute('data-scope-key', item.key);
        const copy = el('span', 'st-copy');
        copy.appendChild(el('b', '', item.label.length > 46 ? item.label.slice(0, 44) + '…' : item.label));
        copy.appendChild(el('span', '', item.kind === 'feature' ? item.desc : item.desc));
        wrap.appendChild(input);
        wrap.appendChild(copy);
        wrap.appendChild(el('span', 'st-cost', '+' + item.weeks.toFixed(1) + 'w'));
        toggles.appendChild(wrap);
      });
    }

    const signals = $('scope-signals');
    if (signals) {
      signals.innerHTML = '';
      const list = [];
      if (!state.activeId) list.push({ text: 'No brief is open. Analyse a request to model real deliverables.', tone: 'amber' });
      else {
        if (state.missing.length) list.push({ text: state.missing.length + ' missing decision' + (state.missing.length === 1 ? '' : 's') + ' could add ' + Math.max(1, Math.round(state.missing.length * 0.6)) + ' weeks of rework.', tone: 'amber' });
        if (state.unclear.length) list.push({ text: state.unclear.length + ' ambiguous requirement' + (state.unclear.length === 1 ? '' : 's') + ' increase the risk buffer.', tone: 'amber' });
        if (state.questions.length) list.push({ text: state.questions.length + ' client question' + (state.questions.length === 1 ? '' : 's') + ' still unanswered before scope lock.', tone: 'amber' });
        if (model.clarity < preferences.clarityThreshold) list.push({ text: 'Clarity ' + model.clarity + ' is below your ' + preferences.clarityThreshold + '/100 gate — keep the buffer.', tone: 'rose' });
        const done = state.checklist.filter((item) => item.done).length;
        if (done) list.push({ text: done + ' of ' + state.checklist.length + ' deliverables are already signed off.', tone: 'green' });
        if (!list.length) list.push({ text: 'No open scope signals — this brief is ready to price.', tone: 'green' });
      }
      list.slice(0, 5).forEach((signal) => {
        const row = el('div', 'scope-signal');
        row.innerHTML = '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zM10.29 3.86L1.82 18a2.25 2.25 0 001.94 3.37h16.48a2.25 2.25 0 001.94-3.37L13.71 3.86a2.25 2.25 0 00-3.42 0z"/></svg>';
        row.appendChild(el('span', '', signal.text));
        signals.appendChild(row);
      });
    }

    setText('scope-budget', money(model.budget));
    setText('scope-budget-range', model.items.length ? money(model.budgetLow) + ' – ' + money(model.budgetHigh) + ' incl. buffer' : '—');
    setText('scope-weeks', model.calendarWeeks + (model.calendarWeeks === 1 ? ' week' : ' weeks'));
    setText('scope-effort', model.effort.toFixed(1) + ' person-weeks');
    setText('scope-weekly', money(model.weeklyBurn));
    setText('scope-risk', model.riskPct + '%');
    const meter = $('scope-meter');
    if (meter) {
      const fullness = model.items.length ? Math.round((model.enabled.length / model.items.length) * 100) : 0;
      meter.style.width = clamp(fullness, 0, 100) + '%';
    }
    const note = $('scope-note');
    if (note) {
      const deliverableCount = model.items.filter((item) => item.kind === 'deliverable').length;
      note.textContent = state.activeId && deliverableCount
        ? model.team + ' people at ' + money(model.rate) + '/week · ' + model.enabled.length + ' of ' + model.items.length + ' scope items enabled.'
        : 'Open a brief with deliverables to model this project. The optional features below still estimate on their own.';
    }

    const phaseWrap = $('scope-phases');
    if (phaseWrap) {
      phaseWrap.innerHTML = '';
      if (!model.enabled.length) {
        phaseWrap.appendChild(el('p', 'share-empty', 'No deliverables selected yet. Turn on scope items to build the milestone plan.'));
      } else {
        model.phases.forEach((phase, index) => {
          const card = el('div', 'phase-card' + (phase.signed ? ' is-signed' : ''));
          const head = el('div', 'phase-head');
          head.appendChild(el('b', '', phase.name));
          head.appendChild(el('span', phase.signed ? 'chip green' : 'chip gray', phase.signed ? 'Signed off' : phase.weeks + 'w'));
          card.appendChild(head);
          const items = el('div', 'phase-items');
          if (!phase.items.length) items.appendChild(el('p', 'tp-empty', 'No items in this phase.'));
          phase.items.forEach((item) => items.appendChild(el('div', 'phase-item', item.label)));
          card.appendChild(items);
          const meta = el('div', 'phase-meta');
          meta.appendChild(el('span', '', phase.goal));
          meta.appendChild(el('span', '', money(phase.cost)));
          card.appendChild(meta);
          const sign = el('button', 'phase-signoff' + (phase.signed ? ' is-signed' : ''), phase.signed ? '✓ Gate signed' : 'Sign off gate');
          sign.type = 'button';
          sign.setAttribute('data-phase-index', String(index));
          card.appendChild(sign);
          phaseWrap.appendChild(card);
        });
      }
    }
    const signedCount = model.phases.filter((phase) => phase.signed).length;
    setText('scope-phase-progress', signedCount + '/3 signed off');
  }

  function toggleScopeItem(key, checked) {
    const set = scopeOnSet();
    if (checked) set.add(key); else set.delete(key);
    state.scope.on = Array.from(set);
    state.scope.signed = [false, false, false];
    renderScopeView();
    if (state.activeId) saveCurrentProject();
  }

  function buildProposal(model) {
    const reviewed = state.confirmed.slice(0, 8);
    const questions = state.questions.concat(state.missing).slice(0, 8);
    const signed = model.phases.filter((phase) => phase.signed).length;
    const phaseRows = model.phases.map((phase) => (
      '<tr><td><strong>' + escHtml(phase.name) + '</strong><br /><span style="color:#667085;font-size:9px">' + escHtml(phase.goal) + '</span></td>' +
      '<td>' + phase.items.map((item) => escHtml(item.label)).join('<br />') + '</td>' +
      '<td>' + phase.weeks + 'w</td>' +
      '<td>' + (phase.signed ? 'Signed off' : 'Pending') + '</td>' +
      '<td>' + money(phase.cost) + '</td></tr>'
    )).join('');
    const requirements = reviewed.length
      ? '<ul>' + reviewed.map((item) => '<li>' + escHtml(item) + '</li>').join('') + '</ul>'
      : '<p style="color:#667085">No confirmed requirements captured yet.</p>';
    const openItems = questions.length
      ? '<ul>' + questions.map((item) => '<li>' + escHtml(item) + '</li>').join('') + '</ul>'
      : '<p style="color:#667085">No open items — scope is ready to sign.</p>';
    const preparedFor = (currentShare()?.review?.name) ||
      (els.metaTitle && els.metaTitle.value.trim()) ||
      state.title || 'Client';
    return '' +
      '<div class="prop-page">' +
        '<div class="prop-top">' +
          '<div class="prop-brand"><span class="prop-mark">BR</span><div><strong>BriefReady</strong><small>Statement of Work</small></div></div>' +
          '<div class="prop-meta"><span>Prepared for ' + escHtml(preparedFor) + '</span><span>' + new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) + '</span><span>Prepared by ' + escHtml(AUTH.user?.username || 'BriefReady workspace') + '</span></div>' +
        '</div>' +
        '<div class="prop-title">' +
          '<p class="prop-kicker">Project proposal</p>' +
          '<h1>' + escHtml(state.title || 'Untitled project') + '</h1>' +
          '<p>' + escHtml(state.domain) + (model.calendarWeeks ? ' · ' + model.calendarWeeks + ' week delivery' : '') + ' · ' + escHtml(model.polish) + ' polish</p>' +
        '</div>' +
        '<div class="prop-hero">' +
          '<div class="prop-score"><b>' + model.clarity + '</b><span>Clarity score</span></div>' +
          '<div class="prop-hero-copy">' + (reviewed[0] ? escHtml(reviewed[0]) : escHtml((els.metaAudience && els.metaAudience.value.trim()) || 'Scope and milestones for the engagement described below.')) + '</div>' +
        '</div>' +
        '<section class="prop-section"><h2>Confirmed requirements</h2>' + requirements + '</section>' +
        '<section class="prop-section"><h2>Scope & deliverables</h2><table class="prop-table"><thead><tr><th>Item</th><th>Weight</th><th>Status</th><th>Estimate</th></tr></thead><tbody>' +
          model.enabled.map((item) => '<tr><td>' + escHtml(item.label) + '</td><td>' + item.weeks.toFixed(1) + 'w</td><td>' + (item.kind === 'deliverable' ? 'Brief deliverable' : 'Optional feature') + '</td><td>' + (item.kind === 'feature' ? 'Included' : 'Core') + '</td></tr>').join('') +
        '</tbody></table></section>' +
        '<section class="prop-section"><h2>Phased delivery milestones</h2><table class="prop-table"><thead><tr><th>Phase</th><th>Included items</th><th>Sprint</th><th>Gate</th><th>Cost</th></tr></thead><tbody>' + phaseRows + '</tbody></table>' +
          '<div class="prop-total"><span>Total investment <small>(indicative, before tax)</small></span><span>' + money(model.budgetLow) + ' – ' + money(model.budgetHigh) + '</span></div></section>' +
        '<section class="prop-section"><h2>Commercials</h2><table class="prop-table"><tbody>' +
          '<tr><td>Budget estimate</td><td>' + money(model.budget) + '</td></tr>' +
          '<tr><td>Effort</td><td>' + model.effort.toFixed(1) + ' person-weeks</td></tr>' +
          '<tr><td>Timeline</td><td>' + model.calendarWeeks + ' weeks</td></tr>' +
          '<tr><td>Team & rate</td><td>' + model.team + ' people · ' + money(model.rate) + '/week</td></tr>' +
          '<tr><td>Clarity risk buffer</td><td>' + model.riskPct + '%</td></tr>' +
          '<tr><td>Milestone gates signed</td><td>' + signed + ' of 3</td></tr>' +
        '</tbody></table></section>' +
        '<section class="prop-section"><h2>Open items before kickoff</h2>' + openItems + '</section>' +
        '<div class="prop-foot"><span>Generated by BriefReady · brief-ready-liart.vercel.app</span><span>Clarity score ' + model.clarity + '/100 · ' + escHtml(new Date().toISOString().slice(0, 10)) + '</span></div>' +
      '</div>';
  }

  function exportProposal() {
    if (!state.activeId) {
      showToast('Analyse or open a brief before exporting a proposal');
      return;
    }
    const model = computeScope();
    if (!model.enabled.length) {
      showToast('Turn on at least one scope item first');
      return;
    }
    const sheet = $('proposal-sheet');
    if (!sheet) return;
    sheet.innerHTML = buildProposal(model);
    document.body.classList.add('printing-proposal');
    const cleanup = () => document.body.classList.remove('printing-proposal');
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      try { window.print(); } catch (err) { console.error('Print failed:', err); cleanup(); }
      setTimeout(cleanup, 800);
    }, 60);
    showToast('Print dialog open — choose Save as PDF');
  }

  /* ---------- Navigation ------------------------------------------------- */


  /* The navigation rail is always a slide-over drawer: closed by default,
     opened by the hamburger, and auto-closed after any navigation. */
  function sidebarIsOverlay() {
    return true;
  }

  function syncSidebarA11y() {
    const shell = $('app-shell');
    const open = shell?.dataset.open === 'true';
    const sidebar = $('sidebar');
    const toggle = $('sidebar-toggle');
    document.body.classList.toggle('drawer-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    if (sidebar) {
      sidebar.inert = !open;
      sidebar.setAttribute('aria-hidden', String(!open));
    }
  }

  function closeSidebar(options = {}) {
    const shell = $('app-shell');
    if (!shell) return;
    const wasOpen = shell.dataset.open === 'true';
    shell.dataset.open = 'false';
    syncSidebarA11y();
    if (wasOpen && options.restoreFocus) $('sidebar-toggle')?.focus({ preventScroll: true });
  }

  function closeMobileSidebar() {
    closeSidebar();
  }

  function toggleSidebar() {
    const shell = $('app-shell');
    if (!shell) return;
    const open = shell.dataset.open === 'true';
    if (open) {
      closeSidebar({ restoreFocus: true });
      return;
    }
    shell.dataset.open = 'true';
    syncSidebarA11y();
    const closeBtn = $('sidebar-close-btn');
    if (closeBtn) setTimeout(() => closeBtn.focus({ preventScroll: true }), 60);
  }

  function syncSidebarMode(forceDefault = false) {
    const shell = $('app-shell');
    if (!shell) return;
    if (forceDefault) shell.dataset.open = 'false';
    syncSidebarA11y();
  }

  syncSidebarMode(true);
  if (document.readyState === 'complete') requestAnimationFrame(() => syncSidebarMode());
  else window.addEventListener('load', () => requestAnimationFrame(() => syncSidebarMode()), { once: true });
  window.addEventListener('resize', syncSidebarMode, { passive: true });

  function showView(name, options = {}) {
    const next = VIEW_META[name] ? name : 'home';
    const previousView = currentView;
    const historyMode = options.history || (options.updateHash === false ? 'none' : 'auto');
    currentView = next;
    document.body.dataset.view = next;

    document.querySelectorAll('.view[data-view]').forEach((section) => {
      const active = section.getAttribute('data-view') === next;
      section.classList.toggle('hidden', !active);
      if (active) {
        // Toggle the entrance class without reading offsetWidth: a freshly
        // shown section restarts its CSS animation naturally on the next
        // style pass, so no synchronous layout flush is needed here.
        section.classList.remove('is-entering');
        section.classList.add('is-entering');
      }
    });

    document.querySelectorAll('.nav-link[data-nav]').forEach((link) => {
      const active = link.getAttribute('data-nav') === next;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    setText('view-title', VIEW_META[next].title);
    setText('view-eyebrow', VIEW_META[next].eyebrow);
    const eyebrowEl = $('view-eyebrow');
    if (eyebrowEl) eyebrowEl.classList.toggle('hidden', !VIEW_META[next].eyebrow);

    const header = document.querySelector('.app-header');
    if (header) header.dataset.overview = next === 'projects' ? 'true' : 'false';

    const newBtn = $('topbar-new-btn');
    if (newBtn) newBtn.style.display = next === 'projects' ? '' : 'none';

    closeMobileSidebar();

    if (next === 'home') renderHomeSurface();
    if (next === 'projects') renderProjectsView();
    if (next === 'workspace') {
      renderWorkspaceChrome();
      syncWorkspaceDefaultChip();
      syncViewportMetrics();
    }
    if (next === 'scope') renderScopeView();
    if (next === 'settings') {
      applyPreferences({ silent: true });
      renderSettingsAccount();
    }
    if (next === 'profile') renderProfileSurface();

    if (!options.keepScroll) {
      window.scrollTo({ top: 0, behavior: preferences.motion ? 'smooth' : 'auto' });
    }
    if (options.updateHash !== false && historyMode !== 'none') {
      try {
        const url = '#' + next;
        const entry = { briefReady: true, view: next };
        if (next !== previousView || historyMode === 'push') history.pushState(entry, '', url);
        else history.replaceState(entry, '', url);
      } catch { /* ignore */ }
    }
    if (options.focusRequest) {
      setTimeout(() => {
        const input = $('request-input');
        if (input) input.focus({ preventScroll: true });
      }, 280);
    }
  }

  function startNewBrief(options = {}) {
    showView('workspace');
    if (state.isAnalysing) return;
    resetWorkspace();
    setMode('standard');
    if (options.example) {
      const text = DEMO_SCENARIOS.whatsapp;
      if (els.requestInput) els.requestInput.value = text;
      updateCharCount();
      setError('');
      setTimeout(() => analyseWithAI(text, true), 160);
    } else if (!options.keepFocus) {
      setTimeout(() => els.requestInput?.focus({ preventScroll: true }), 280);
    }
  }

  function openSettingsSection(id) {
    if (currentView !== 'settings') showView('settings');
    setTimeout(() => {
      const target = $(id);
      if (target) target.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
      document.querySelectorAll('#settings-menu button[data-settings-target]').forEach((button) => {
        button.classList.toggle('is-active', button.getAttribute('data-settings-target') === id);
      });
    }, 120);
  }

  /* ---------- Info / password helpers ----------------------------------- */

  function showInfo(title, body, okLabel) {
    if (!els.confirmModal) return;
    els.confirmTitle.textContent = title;
    els.confirmBody.textContent = body;
    els.confirmOk.textContent = okLabel || 'Got it';
    els.confirmOk.className = 'btn btn-primary btn-sm';
    els.confirmCancel.classList.add('hidden');
    els.confirmModal.hidden = false;
    syncBodyLock();
    return new Promise((resolve) => { confirmResolve = resolve; });
  }

  function settleInfoCancelVisibility() {
    els.confirmCancel?.classList.remove('hidden');
  }

  async function signOut() {
    const ok = await askConfirm({
      title: 'Sign out of BriefReady?',
      body: 'Your projects stay saved to your account. You can sign back in any time.',
      okLabel: 'Sign out',
      tone: 'primary'
    });
    if (!ok) return;
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Sign out request failed:', err);
    }
    await handleSignedOut();
    showToast('Signed out');
  }

  function animateAuthRing() {
    const fill = $('auth-ring-fill');
    const score = $('auth-ring-score');
    const circumference = 2 * Math.PI * 38;
    if (fill) {
      fill.style.strokeDasharray = circumference.toFixed(2);
      fill.style.strokeDashoffset = circumference.toFixed(2);
      setTimeout(() => {
        fill.style.strokeDashoffset = (circumference * (1 - 0.78)).toFixed(2);
      }, 260);
    }
    if (!score) return;
    if (!preferences.motion) {
      score.textContent = '78';
      return;
    }
    let value = 0;
    const step = () => {
      value = Math.min(78, value + 3);
      score.textContent = String(value);
      if (value < 78) setTimeout(step, 26);
    };
    setTimeout(step, 300);
  }

  /* ---------- Auth wiring ----------------------------------------------- */

  els.authOpenBtn?.addEventListener('click', showAuthGate);
  els.authAccountBtn?.addEventListener('click', openAccountModal);
  els.accountCloseBtn?.addEventListener('click', closeAccountModal);
  els.accountBackdrop?.addEventListener('click', closeAccountModal);
  $('account-done-btn')?.addEventListener('click', closeAccountModal);
  els.authTabSignin?.addEventListener('click', () => setAuthMode('signin'));
  els.authTabSignup?.addEventListener('click', () => setAuthMode('signup'));
  els.authDemoFill?.addEventListener('click', () => {
    if (!els.authUsername || !els.authPassword || !els.authForm) return;
    const demoUser = (els.authDemoUsername?.textContent || 'Demo').trim();
    const demoPass = (els.authDemoPassword?.textContent || 'Demo12345').trim();
    setAuthMode('signin');
    els.authUsername.value = demoUser;
    els.authPassword.value = demoPass;
    clearAuthMessages();
    if (els.authDemoFill) {
      els.authDemoFill.disabled = true;
      setTimeout(() => { if (els.authDemoFill) els.authDemoFill.disabled = false; }, 1400);
    }
    if (typeof els.authForm.requestSubmit === 'function') els.authForm.requestSubmit();
    else els.authForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  els.authForm?.addEventListener('submit', submitAuthForm);
  els.authForgot?.addEventListener('click', () => {
    showInfo(
      'Reset your password',
      'Self-serve password reset is not enabled in this deployment. If you linked Google, sign in with Google to recover access. Otherwise ask the workspace owner to reset the account.'
    );
  });
  // (demo shortcut intentionally removed — the live site uses the real sign-in form)
  $('auth-remember')?.addEventListener('change', (event) => {
    showToast(event.target.checked ? 'This device will keep you signed in' : 'You will still stay signed in until the session expires');
  });

  els.authGoogleBtn?.addEventListener('click', (event) => {
    event.preventDefault();
    const params = new URLSearchParams(location.search);
    params.delete('auth');
    params.delete('authError');
    const query = params.toString();
    const next = location.pathname + (query ? '?' + query : '') + location.hash;
    const label = els.authGoogleBtn.querySelector('span');
    els.authGoogleBtn.setAttribute('aria-busy', 'true');
    if (label) label.textContent = 'Opening Google…';
    location.assign('/api/auth/google?next=' + encodeURIComponent(next || '/#workspace'));
  });
  window.addEventListener('pageshow', () => {
    els.authGoogleBtn?.removeAttribute('aria-busy');
    const label = els.authGoogleBtn?.querySelector('span');
    if (label) label.textContent = 'Continue with Google';
  });

  els.authTogglePassword?.addEventListener('click', () => {
    if (!els.authPassword) return;
    const show = els.authPassword.type === 'password';
    els.authPassword.type = show ? 'text' : 'password';
    els.authTogglePassword.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    els.authTogglePassword.style.color = show ? 'var(--royal)' : '';
  });

  els.authSyncNowBtn?.addEventListener('click', async () => {
    try {
      await syncFromCloud();
      showToast('Projects refreshed from your account');
    } catch (err) {
      console.error('Manual sync failed:', err);
      setSyncStatus('error');
      showToast('Sync failed — check your connection');
    }
  });
  els.authSignoutBtn?.addEventListener('click', signOut);
  $('account-profile-btn')?.addEventListener('click', () => {
    closeAccountModal();
    showView('profile');
  });
  $('account-settings-btn')?.addEventListener('click', () => {
    closeAccountModal();
    showView('settings');
  });

  /* ---------- Artifact & confirm wiring --------------------------------- */

  $('text-modal-close')?.addEventListener('click', closeArtifact);
  $('text-modal-backdrop')?.addEventListener('click', closeArtifact);
  els.textModalCopy?.addEventListener('click', () => copyText(artifactText, 'Copied to clipboard'));
  els.textModalDownload?.addEventListener('click', () => downloadText(artifactText, artifactFile));

  els.confirmCancel?.addEventListener('click', () => {
    settleConfirm(false);
    settleInfoCancelVisibility();
  });
  els.confirmOk?.addEventListener('click', () => {
    settleConfirm(true);
    settleInfoCancelVisibility();
  });
  $('confirm-backdrop')?.addEventListener('click', () => {
    settleConfirm(false);
    settleInfoCancelVisibility();
  });

  document.addEventListener('click', (event) => {
    const navTarget = event.target.closest('[data-nav]');
    if (navTarget) {
      event.preventDefault();
      showView(navTarget.getAttribute('data-nav'));
      closeSidebar();
      return;
    }

    const actionTarget = event.target.closest('[data-action]');
    if (actionTarget) {
      const action = actionTarget.getAttribute('data-action');
      if (action === 'new-brief') startNewBrief();
      if (action === 'example') startNewBrief({ example: true });
      return;
    }

    const filter = event.target.closest('#overview-filters .filter-chip[data-filter]');
    if (filter) {
      const value = filter.getAttribute('data-filter');
      projectFilter = value;
      const select = $('projects-status');
      if (select) select.value = value;
      if (currentView !== 'projects') showView('projects');
      else renderProjectsView();
      return;
    }

    const settingsTarget = event.target.closest('[data-settings-target]');
    if (settingsTarget) {
      openSettingsSection(settingsTarget.getAttribute('data-settings-target'));
      return;
    }

    const editProfile = event.target.closest('[data-profile-edit], #settings-edit-profile, #profile-edit-btn');
    if (editProfile) {
      openAccountModal();
      return;
    }

    const exportActive = event.target.closest('[data-export-active]');
    if (exportActive) {
      const ctx = anyContext();
      if (ctx) downloadMarkdown(ctx);
      return;
    }

    const legal = event.target.closest('[data-legal]');
    if (legal) {
      event.preventDefault();
      const kind = legal.getAttribute('data-legal');
      showInfo(
        kind === 'terms' ? 'Terms of use' : 'Privacy',
        kind === 'terms'
          ? 'BriefReady is a workspace for turning client requests into structured briefs. You are responsible for the content you paste and share. This deployment stores projects in your account and keeps a local cache on this device.'
          : 'Your briefs, revisions and preferences are stored in your account and cached on this device so the workspace opens quickly. You can export or delete every project from Settings at any time.'
      );
    }
  });

  /* ---------- Sidebar & views ------------------------------------------- */

  $('sidebar-toggle')?.addEventListener('click', toggleSidebar);
  $('sidebar-close-btn')?.addEventListener('click', () => closeSidebar({ restoreFocus: true }));
  $('sidebar-backdrop')?.addEventListener('click', () => closeSidebar({ restoreFocus: true }));
  $('topbar-new-btn')?.addEventListener('click', () => startNewBrief());
  $('projects-new-btn')?.addEventListener('click', () => startNewBrief());
  $('workspace-new-btn')?.addEventListener('click', () => {
    if (state.isAnalysing) {
      showToast('Wait for the current analysis to finish');
      return;
    }
    startNewBrief();
    showToast('New blank brief ready');
  });
  $('wsr-new-brief-btn')?.addEventListener('click', () => {
    if (state.isAnalysing) {
      showToast('Wait for the current analysis to finish');
      return;
    }
    startNewBrief();
    showToast('New blank brief ready');
  });
  $('print-brief-btn')?.addEventListener('click', () => {
    document.body.classList.add('printing-brief');
    const cleanup = () => document.body.classList.remove('printing-brief');
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      try { window.print(); } catch (err) { console.error('Print failed:', err); cleanup(); }
      setTimeout(cleanup, 800);
    }, 60);
  });

  $('projects-search')?.addEventListener('input', renderProjectsView);
  $('projects-status')?.addEventListener('change', () => {
    projectFilter = $('projects-status').value;
    renderProjectsView();
  });

  $('global-search')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const query = event.currentTarget.value.trim();
    showView('projects');
    const search = $('projects-search');
    if (search) search.value = query;
    if ($('projects-status')) $('projects-status').value = 'all';
    projectFilter = 'all';
    renderProjectsView();
    event.currentTarget.blur();
  });

  $('history-search')?.addEventListener('input', renderHistory);
  $('history-status-filter')?.addEventListener('change', renderHistory);

  $('clear-history-btn')?.addEventListener('click', async () => {
    if (state.isAnalysing) return;
    if (savedProjects().length === 0) {
      showToast('No saved briefs to clear');
      return;
    }
    const ok = await askConfirm({
      title: 'Delete every saved brief?',
      body: 'This removes all ' + savedProjects().length + ' briefs' + (AUTH.user ? ' from your account and every device' : ' from this device') + '. This cannot be undone.',
      okLabel: 'Delete all briefs'
    });
    if (!ok) return;
    state.activeId = null;
    updateRevisionAvailability();
    writeHistory([]);
    renderHistory();
    resetWorkspace();
    if (AUTH.user) {
      try {
        await cloudDeleteAllProjects();
        setSyncStatus('synced');
      } catch (err) {
        console.error('Clear failed:', err);
        setSyncStatus('error');
      }
    }
    showToast('Saved briefs cleared');
  });

  /* ---------- Workspace wiring ------------------------------------------ */

  els.clearBtn?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    resetWorkspace();
    showToast('Workspace cleared');
  });

  els.analyseBtn?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    analyseWithAI(els.requestInput.value, true);
  });

  els.modeStandardBtn?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    setMode('standard');
  });

  els.modeRevisionBtn?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    if (!state.activeId) {
      showToast('Open a brief first, then add a follow-up');
      return;
    }
    enterFollowUpMode();
  });

  $('clarity-breakdown-btn')?.addEventListener('click', () => {
    const panel = els.clarityBreakdown || $('clarity-breakdown');
    if (!panel) return;
    setClarityBreakdownOpen(panel.hasAttribute('hidden'));
  });

  els.requestInput?.addEventListener('input', updateCharCount);
  els.requestInput?.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!state.isAnalysing) analyseWithAI(els.requestInput.value, true);
    }
  });

  els.toggleContextBtn?.addEventListener('click', () => {
    const hidden = els.contextFields?.classList.toggle('hidden');
    els.toggleContextBtn.setAttribute('aria-expanded', String(!hidden));
    if (els.contextChevron) els.contextChevron.style.transform = hidden ? '' : 'rotate(90deg)';
    if (!hidden) {
      const rail = document.querySelector('.ws-col-left');
      if (rail && els.contextFields) {
        requestAnimationFrame(() => {
          const railRect = rail.getBoundingClientRect();
          const fieldRect = els.contextFields.getBoundingClientRect();
          const overflow = fieldRect.bottom - (railRect.bottom - 12);
          if (overflow > 0 && getComputedStyle(rail).position === 'sticky') {
            rail.scrollTo({ top: rail.scrollTop + overflow, behavior: preferences.motion ? 'smooth' : 'auto' });
          }
        });
      }
    }
  });

  els.pasteBtn?.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('Clipboard is empty');
        return;
      }
      els.requestInput.value = text;
      updateCharCount();
      setError('');
      showToast('Pasted from clipboard');
    } catch {
      showToast('Clipboard access blocked — paste with Ctrl+V');
      els.requestInput.focus();
    }
  });

  els.cycleSamplesBtn?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    const samples = [
      'Build a modern website quickly — e.g. portfolio site with pricing, contact form, and blog. Target audience: freelancers and small businesses wanting fast, clean design.',
      'Build an iOS and Android fitness app with user login, workout tracker, and push notifications in 6 weeks.',
      'Need an e-commerce store with 5 pages, product gallery, and Stripe checkout by next Friday. Make it look clean.',
      'Create an AI customer support chatbot for our SaaS dashboard with analytics charts. Keep it simple and affordable.',
      'Redesign our Figma UI/UX portfolio and landing page soon so it looks professional.'
    ];
    sampleCycleIdx = (sampleCycleIdx + 1) % samples.length;
    els.requestInput.value = samples[sampleCycleIdx];
    updateCharCount();
    setError('');
    setMode('standard');
    els.requestInput.focus();
    showToast('Sample ' + (sampleCycleIdx + 1) + ' of ' + samples.length + ' — analyse when ready');
  });

  $('simulate-reply-btn')?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    if (!state.activeId) {
      showToast('Open a brief first so the reply has something to compare');
      return;
    }
    setMode('revision');
    els.requestInput.value = DEMO_SCENARIOS.scopeCreep;
    updateCharCount();
    setError('');
    els.requestInput.focus();
    showToast('Simulated client reply pasted — analyse to see the scope impact');
  });

  $('reset-clarity-btn')?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    state.clarityPct = state.aiClarityPct;
    updateClarityUI(computeExplainableClarity());
    saveCurrentProject();
    showToast('Reverted to the AI clarity score');
  });

  $('clarify-unclear-btn')?.addEventListener('click', () => {
    if (!state.unclear.length) {
      showToast('No unclear wording to clarify');
      return;
    }
    addQuestionIfUnique(buildClarificationQuestion(state.unclear[0]));
    $('card-questions')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'center' });
  });

  els.activeProjectTitle?.addEventListener('blur', () => {
    state.title = els.activeProjectTitle.value.trim() || state.domain;
    saveCurrentProject();
    showToast('Title updated');
  });

  els.activeProjectStatus?.addEventListener('change', () => {
    state.status = els.activeProjectStatus.value;
    if (els.footerStatusBadge) {
      els.footerStatusBadge.textContent = state.status;
      els.footerStatusBadge.className = 'status-pill ' + statusTone(state.status);
    }
    saveCurrentProject();
    showToast('Status updated to ' + state.status);
  });

  els.undoBtn?.addEventListener('click', () => {
    if (state.isAnalysing || state.undoStack.length === 0) return;
    state.redoStack.push(snapshotEditable());
    const previous = state.undoStack.pop();
    applySnapshot(previous);
    updateUndoRedoButtons();
  });

  els.redoBtn?.addEventListener('click', () => {
    if (state.isAnalysing || state.redoStack.length === 0) return;
    state.undoStack.push(snapshotEditable());
    const next = state.redoStack.pop();
    applySnapshot(next);
    updateUndoRedoButtons();
  });

  els.duplicateRevBtn?.addEventListener('click', () => {
    if (!state.activeId || state.isAnalysing) return;
    const nextVersion = 'v' + (state.revisions.length + 1);
    state.revisions.push({
      version: nextVersion,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      brief: currentBriefObject(),
      aiClarityPct: state.aiClarityPct,
      revisionSummary: state.revisionSummary
    });
    state.activeRevIdx = state.revisions.length - 1;
    state.status = 'Revised';
    if (els.activeProjectStatus) els.activeProjectStatus.value = 'Revised';
    if (els.footerStatusBadge) {
      els.footerStatusBadge.textContent = 'Revised';
      els.footerStatusBadge.className = 'status-pill purple';
    }
    renderRevisionPills();
    saveCurrentProject();
    showToast('Saved snapshot ' + nextVersion);
  });

  document.querySelectorAll('.add-item-btn').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.isAnalysing) return;
      if (!state.activeId) {
        showToast('Analyse a request before editing sections');
        return;
      }
      const target = button.getAttribute('data-add');
      pushUndo();
      if (target === 'checklist') state.checklist.push({ text: 'New deliverable', done: false });
      else if (Array.isArray(state[target])) state[target].push('New item');
      recalculateClarity();
      renderAll();
      saveCurrentProject();
      // Drop the caret straight into the freshly added row so it can be typed over immediately.
      const listId = { confirmed: 'list-confirmed', unclear: 'list-unclear', missing: 'list-missing', checklist: 'list-checklist', questions: 'list-questions' }[target];
      const list = listId ? $(listId) : null;
      const row = list ? list.lastElementChild : null;
      const editable = row ? row.querySelector('.edit-text, .check-text') : null;
      if (editable) {
        const selector = target === 'checklist' ? '.check-text' : '.edit-text';
        if (row.querySelector(selector) === editable) {
          editable.focus({ preventScroll: false });
          try {
            const range = document.createRange();
            range.selectNodeContents(editable);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
          } catch { /* focus alone is enough */ }
        }
      }
      showToast(target === 'checklist' ? 'Deliverable added — type to name it' : 'Item added — type to replace the placeholder');
    });
  });

  document.querySelectorAll('.sample-btn').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.isAnalysing) return;
      setMode('standard');
      els.requestInput.value = button.getAttribute('data-sample');
      updateCharCount();
      setError('');
      analyseWithAI(els.requestInput.value, true);
    });
  });

  document.querySelectorAll('.scenario-btn').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.isAnalysing) return;
      const key = button.getAttribute('data-scenario');
      const text = DEMO_SCENARIOS[key];
      if (!text) return;
      if (key === 'scopeCreep' && state.activeId) setMode('revision');
      else setMode('standard');
      els.requestInput.value = text;
      updateCharCount();
      setError('');
      analyseWithAI(text, true);
    });
  });

  /* ---------- Exports ---------------------------------------------------- */

  els.copyFullBtn?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) copyText(formatBriefMarkdown(ctx), 'Full brief copied');
  });
  els.copyClientMsgBtn?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) previewClientMessage(ctx);
  });
  els.copyHandoffBtn?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) previewHandoff(ctx);
  });
  els.downloadMdBtn?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) downloadMarkdown(ctx);
  });
  els.copyQuestionsBtn?.addEventListener('click', () => {
    const text = state.questions.length
      ? state.questions.map((item, index) => (index + 1) + '. ' + item).join('\n')
      : 'No clarification questions remain.';
    copyText(text, state.questions.length ? 'Clarification questions copied' : 'No open questions to copy');
  });

  $('quick-message-btn')?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) previewClientMessage(ctx);
  });
  $('quick-questions-btn')?.addEventListener('click', () => {
    if (currentView !== 'workspace') showView('workspace');
    if (!state.questions.length) {
      const ctx = latestProject();
      if (!ctx) {
        showToast('Create a brief to collect questions');
        return;
      }
      loadSavedProject(ctx, { silent: true });
    }
    setTimeout(() => {
      $('card-questions')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'center' });
    }, 260);
  });
  $('quick-export-btn')?.addEventListener('click', () => {
    const latest = latestProject();
    if (!latest) {
      showToast('Analyse a brief before exporting');
      return;
    }
    downloadMarkdown(projectContext(latest));
  });

  /* ---------- Share portal wiring ---------------------------------------- */

  $('share-publish')?.addEventListener('click', publishShare);
  $('share-copy')?.addEventListener('click', () => {
    const share = currentShare();
    if (share) copyText(shareUrl(share.token), 'Client link copied');
  });
  $('share-open')?.addEventListener('click', () => {
    const share = currentShare();
    if (share) window.open(shareUrl(share.token), '_blank', 'noopener');
  });
  $('share-refresh')?.addEventListener('click', refreshShare);
  $('share-apply')?.addEventListener('click', applyShareResponse);
  $('share-revoke')?.addEventListener('click', revokeShare);
  $('share-revoke-top')?.addEventListener('click', revokeShare);
  $('share-delete-approved')?.addEventListener('click', deleteApprovedShare);
  $('share-delete-top')?.addEventListener('click', deleteApprovedShare);
  $('share-btn')?.addEventListener('click', () => {
    if (currentView !== 'workspace') showView('workspace');
    setTimeout(() => {
      $('share-panel')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
      if (currentShare()) refreshShare();
    }, 140);
  });
  $('share-history')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-share-token]');
    if (!button) return;
    const token = button.getAttribute('data-share-token');
    const item = SHARE.list.find((share) => share.token === token);
    if (!item) return;
    const project = readHistory().find((entry) => entry.id === item.clientId);
    if (!project) {
      showToast('That project is not stored on this device');
      return;
    }
    loadSavedProject(project, { silent: true });
    if (currentView !== 'workspace') showView('workspace');
    setTimeout(() => $('share-panel')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' }), 160);
  });

  /* ---------- Transcript wiring ------------------------------------------ */

  function openVoiceModal() {
    if (!els.voiceModal) return;
    els.voiceModal.hidden = false;
    syncBodyLock();
    setTimeout(() => {
      $('transcript-input')?.focus({ preventScroll: true });
    }, 120);
  }

  function closeVoiceModal() {
    if (!els.voiceModal || els.voiceModal.hidden) return;
    if (TRANSCRIPT.recording) {
      TRANSCRIPT.stopping = true;
      try { TRANSCRIPT.stopLive?.(); } catch { /* ignore */ }
      try { TRANSCRIPT.recognizer?.stop(); } catch { /* ignore */ }
    } else {
      stopLiveTicker();
      setLiveUI(false);
    }
    if (AUDIO_TRANSCRIBE.recorder && AUDIO_TRANSCRIBE.recorder.state !== 'inactive') {
      try { AUDIO_TRANSCRIBE.recorder.stop(); } catch { /* ignore */ }
    }
    els.voiceModal.hidden = true;
    syncBodyLock();
  }

  els.voiceOpenBtn?.addEventListener('click', openVoiceModal);
  els.voiceCloseBtn?.addEventListener('click', closeVoiceModal);
  els.voiceBackdrop?.addEventListener('click', closeVoiceModal);

  $('transcript-parse')?.addEventListener('click', extractTranscript);
  $('transcript-use')?.addEventListener('click', applyTranscript);
  $('transcript-record')?.addEventListener('click', toggleVoiceCapture);
  $('transcript-file')?.addEventListener('change', (event) => {
    readTranscriptFile(event.target.files && event.target.files[0]);
    event.target.value = '';
  });
  $('transcript-clear')?.addEventListener('click', () => {
    const input = $('transcript-input');
    if (input) input.value = '';
    TRANSCRIPT.rows = [];
    TRANSCRIPT.result = null;
    $('transcript-result')?.classList.add('hidden');
    $('transcript-use')?.classList.add('hidden');
    const badge = $('transcript-badge');
    if (badge) { badge.className = 'chip gray'; badge.textContent = 'Optional'; }
    setText('transcript-meta', '');
    const status = $('transcript-rec-status');
    if (status) status.textContent = '';
    showToast('Transcript cleared');
  });
  $('transcript-input')?.addEventListener('input', () => {
    if (!TRANSCRIPT.result) return;
    const badge = $('transcript-badge');
    if (badge) { badge.className = 'chip amber'; badge.textContent = 'Edited — re-extract'; }
  });
  $('transcript-audio-record')?.addEventListener('click', toggleAudioRecording);
  $('transcript-audio-file')?.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    transcribeAudioFile(file);
  });

  /* ---------- Workspace section navigation ------------------------------- */

  const viewportMetrics = { headerH: -1, navH: -1, cardTop: -1 };
  let viewportMetricsQueued = false;

  function measureViewportMetrics() {
    const header = document.querySelector('.app-header');
    const nav = document.getElementById('workspace-nav');
    const workspace = document.getElementById('view-workspace');
    const card = document.getElementById('request-card');

    // Read phase: collect every geometry value before writing any style.
    const headerH = header ? header.offsetHeight : 0;
    const navH = nav ? nav.offsetHeight : 0;
    let cardTop = null;
    if (card && workspace && !workspace.classList.contains('hidden')) {
      // Layout top of the request card (ignores the view enter transform), so
      // the workspace input can stretch to put Analyze at the viewport bottom.
      let top = 0;
      let node = card;
      while (node && node !== document.body) {
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      cardTop = Math.round(top);
    }

    // Write phase: only update custom properties whose values actually changed.
    const root = document.documentElement;
    if (headerH !== viewportMetrics.headerH) {
      viewportMetrics.headerH = headerH;
      root.style.setProperty('--app-header-h', headerH + 'px');
    }
    if (navH !== viewportMetrics.navH) {
      viewportMetrics.navH = navH;
      root.style.setProperty('--ws-nav-h', navH + 'px');
    }
    if (cardTop !== null && cardTop !== viewportMetrics.cardTop) {
      viewportMetrics.cardTop = cardTop;
      root.style.setProperty('--ws-card-top', cardTop + 'px');
    }
  }

  function syncViewportMetrics() {
    if (viewportMetricsQueued) return;
    viewportMetricsQueued = true;
    requestAnimationFrame(() => {
      viewportMetricsQueued = false;
      measureViewportMetrics();
    });
  }

  function setWorkspaceChip(chip) {
    document.querySelectorAll('.ws-nav-chip').forEach((item) => {
      if (item === chip) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
  }

  function syncWorkspaceDefaultChip() {
    const first = document.querySelector('.ws-nav-chip[data-ws-target="request-card"]');
    if (first) setWorkspaceChip(first);
  }

  document.querySelectorAll('[data-ws-target]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const openId = chip.getAttribute('data-ws-open');
      if (openId) {
        const details = document.getElementById(openId);
        if (details && details.tagName === 'DETAILS') details.open = true;
      }

      syncViewportMetrics();
      const target = document.getElementById(chip.getAttribute('data-ws-target'));
      if (!target || target.classList.contains('hidden')) {
        setWorkspaceChip(chip);
        const hasBrief = Boolean(state.activeId) && !els.outputGrid?.classList.contains('hidden');
        const targetId = chip.getAttribute('data-ws-target');
        // A brief can exist before the diff panel (needs a second version or
        // scope-change summary). Send the user to the nearest useful section
        // instead of a dead tap, and explain what unlocks it.
        const fallback = hasBrief && targetId === 'revision-guardrail' ? $('output-grid') : $('request-card');
        fallback?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
        if (hasBrief) {
          showToast(targetId === 'revision-guardrail'
            ? 'Revision comparison appears after a second version or follow-up analysis'
            : 'This section fills in after your next analysis');
        } else {
          showToast('Build a brief first — this section fills in after analysis');
        }
        return;
      }

      setWorkspaceChip(chip);
      const targetRect = target.getBoundingClientRect();
      const headerH = viewportMetrics.headerH >= 0
        ? viewportMetrics.headerH
        : (document.querySelector('.app-header')?.offsetHeight || 0);
      const navH = viewportMetrics.navH >= 0
        ? viewportMetrics.navH
        : (document.getElementById('workspace-nav')?.offsetHeight || 0);
      const top = targetRect.top + window.scrollY - headerH - navH - 18;
      window.scrollTo({ top: Math.max(0, top), behavior: preferences.motion ? 'smooth' : 'auto' });
      target.classList.remove('ws-flash');
      // Restart the flash on the next frame instead of forcing a synchronous
      // layout read before adding the class.
      requestAnimationFrame(() => target.classList.add('ws-flash'));
      clearTimeout(target.__wsFlashTimer);
      target.__wsFlashTimer = setTimeout(() => {
        target.classList.remove('ws-flash');
        target.__wsFlashTimer = null;
      }, 1400);
    });
  });

  document.querySelectorAll('[data-ws-action="followup"]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.classList.contains('ws-nav-chip')) setWorkspaceChip(button);
      enterFollowUpMode();
    });
  });

  syncViewportMetrics();
  window.addEventListener('resize', syncViewportMetrics, { passive: true });
  window.addEventListener('load', syncViewportMetrics, { once: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncViewportMetrics);
  if (window.ResizeObserver) {
    const header = document.querySelector('.app-header');
    if (header) new ResizeObserver(syncViewportMetrics).observe(header);
    const nav = document.getElementById('workspace-nav');
    if (nav) new ResizeObserver(syncViewportMetrics).observe(nav);
  }

  /* ---------- Scope studio wiring ---------------------------------------- */

  let scopeSaveTimer = null;
  const persistScopeSoon = () => {
    clearTimeout(scopeSaveTimer);
    scopeSaveTimer = setTimeout(() => {
      if (state.activeId) saveCurrentProject();
    }, 360);
  };

  $('scope-toggles')?.addEventListener('change', (event) => {
    const input = event.target.closest('[data-scope-key]');
    if (!input) return;
    toggleScopeItem(input.getAttribute('data-scope-key'), input.checked);
  });

  $('scope-team')?.addEventListener('input', (event) => {
    state.scope.team = clamp(Math.round(Number(event.target.value) || 2), 1, 6);
    setText('scope-team-val', state.scope.team);
    renderScopeView();
    persistScopeSoon();
  });
  $('scope-rate')?.addEventListener('input', (event) => {
    state.scope.rate = clamp(Math.round((Number(event.target.value) || 1800) / 100) * 100, 600, 4000);
    setText('scope-rate-val', money(state.scope.rate));
    renderScopeView();
    persistScopeSoon();
  });
  $('scope-polish')?.addEventListener('change', (event) => {
    state.scope.polish = normalizePolish(event.target.value);
    renderScopeView();
    if (state.activeId) saveCurrentProject();
  });
  $('scope-quick')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-scope-quick]');
    if (!button) return;
    const kind = button.getAttribute('data-scope-quick');
    if (kind === 'reset') {
      state.scope = normScope(null);
      renderScopeView();
      if (state.activeId) saveCurrentProject();
      showToast('Scope model reset to defaults');
      return;
    }
    const presets = {
      lean: { team: 1, rate: 1200, polish: 'essential', label: 'Lean scenario applied — solo build, essential polish' },
      balanced: { team: 2, rate: 1800, polish: 'standard', label: 'Balanced scenario applied — two people, standard polish' },
      scale: { team: 4, rate: 2600, polish: 'premium', label: 'Scale scenario applied — four people, premium polish' }
    };
    const preset = presets[kind];
    if (!preset) return;
    state.scope = normScope({ ...state.scope, team: preset.team, rate: preset.rate, polish: preset.polish, signed: [false, false, false] });
    renderScopeView();
    if (state.activeId) saveCurrentProject();
    showToast(preset.label);
  });
  $('scope-phases')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-phase-index]');
    if (!button) return;
    const index = Number(button.getAttribute('data-phase-index'));
    if (!Number.isInteger(index) || index < 0 || index > 2) return;
    const next = !state.scope.signed[index];
    state.scope.signed[index] = next;
    renderScopeView();
    if (state.activeId) saveCurrentProject();
    showToast(next ? 'Milestone gate signed off' : 'Milestone gate reopened');
  });
  $('scope-save')?.addEventListener('click', () => {
    if (!state.activeId) {
      showToast('Open a brief before saving its plan');
      return;
    }
    saveCurrentProject();
    showToast('Scope plan saved to ' + (state.title || 'the project'));
  });
  $('scope-export')?.addEventListener('click', exportProposal);

  /* ---------- Settings wiring ------------------------------------------- */

  document.querySelectorAll('[data-theme-option]').forEach((button) => {
    button.addEventListener('click', () => {
      preferences.theme = button.getAttribute('data-theme-option');
      applyPreferences();
      savePreferences();
      showToast(preferences.theme === 'system' ? 'Following your device theme' : 'Theme set to ' + preferences.theme);
    });
  });

  document.querySelectorAll('.swatch[data-accent]').forEach((swatch) => {
    swatch.addEventListener('click', () => {
      preferences.accent = swatch.getAttribute('data-accent');
      applyPreferences();
      savePreferences();
      showToast('Accent colour updated');
    });
  });

  document.querySelectorAll('[data-tone]').forEach((button) => {
    button.addEventListener('click', () => {
      preferences.tone = button.getAttribute('data-tone');
      applyPreferences();
      savePreferences();
      showToast('AI tone: ' + preferences.tone);
    });
  });

  $('settings-motion')?.addEventListener('change', (event) => {
    preferences.motion = event.target.checked;
    applyPreferences();
    savePreferences();
    showToast(preferences.motion ? 'Motion enabled' : 'Motion disabled');
  });

  $('settings-model-behavior')?.addEventListener('change', (event) => {
    preferences.modelBehavior = event.target.checked;
    savePreferences();
    markSettingsDirty();
  });

  $('settings-default-mode')?.addEventListener('change', (event) => {
    preferences.defaultMode = event.target.value === 'revision' ? 'revision' : 'standard';
    savePreferences();
    markSettingsDirty();
  });

  $('settings-language')?.addEventListener('change', (event) => {
    preferences.language = event.target.value;
    savePreferences();
    markSettingsDirty();
  });

  $('settings-language-ui')?.addEventListener('change', (event) => {
    preferences.uiLanguage = event.target.value;
    savePreferences();
    markSettingsDirty();
  });

  const threshold = $('settings-clarity-threshold');
  threshold?.addEventListener('input', () => {
    const value = clamp(Number(threshold.value) || 78, 40, 95);
    preferences.clarityThreshold = value;
    threshold.style.setProperty('--range-pct', ((value - 40) / 55 * 100) + '%');
    setText('settings-threshold-value', value);
    markSettingsDirty();
  });
  threshold?.addEventListener('change', () => {
    savePreferences();
    showToast('Clarity threshold set to ' + preferences.clarityThreshold + '/100');
  });

  [
    ['notif-clarity', 'clarity'],
    ['notif-replies', 'replies'],
    ['notif-weekly', 'weekly'],
    ['notif-marketing', 'marketing']
  ].forEach(([id, key]) => {
    $(id)?.addEventListener('change', (event) => {
      preferences.notifications[key] = event.target.checked;
      savePreferences();
      markSettingsDirty();
    });
  });

  [
    ['export-include-questions', 'questions'],
    ['export-include-quotes', 'quotes']
  ].forEach(([id, key]) => {
    $(id)?.addEventListener('change', (event) => {
      preferences.exports[key] = event.target.checked;
      savePreferences();
      markSettingsDirty();
    });
  });

  $('settings-reset-cache')?.addEventListener('click', async () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    if (AUTH.user) {
      try {
        await syncFromCloud();
        showToast('Local cache reset from your account');
      } catch (err) {
        console.error('Cache reset failed:', err);
        setSyncStatus('error');
        showToast('Could not refresh from your account');
      }
    } else {
      writeHistory([]);
      renderHistory();
      showToast('Local cache cleared');
    }
  });

  $('settings-export')?.addEventListener('click', downloadProjectsBackup);

  $('settings-sync')?.addEventListener('click', async () => {
    if (!AUTH.user) {
      showToast('Sign in to sync across devices');
      return;
    }
    try {
      await syncFromCloud();
      showToast('Workspace refreshed from your account');
    } catch (err) {
      console.error('Sync failed:', err);
      setSyncStatus('error');
      showToast('Sync failed — check your connection');
    }
  });

  $('settings-save-btn')?.addEventListener('click', async () => {
    savePreferences();
    if (AUTH.user) {
      try {
        await syncUserSettings();
        renderSettingsStatus('saved');
        showToast('Changes saved to your account');
      } catch (err) {
        console.error('Settings save failed:', err);
        setSyncStatus('error');
        showToast('Saved on this device — account sync failed');
      }
    } else {
      renderSettingsStatus('saved');
      showToast('Changes saved to this device');
    }
  });

  $('settings-change-password')?.addEventListener('click', () => {
    showInfo(
      'Change password',
      'Self-serve password changes are not enabled in this deployment. Sign in with Google to manage credentials there, or ask the workspace owner to reset the password.'
    );
  });
  $('profile-change-password')?.addEventListener('click', () => {
    showInfo(
      'Change password',
      'Self-serve password changes are not enabled in this deployment. Sign in with Google to manage credentials there, or ask the workspace owner to reset the password.'
    );
  });

  $('settings-delete-projects')?.addEventListener('click', async () => {
    const ok = await askConfirm({
      title: 'Delete all projects?',
      body: 'Every brief, revision and checklist will be removed' + (AUTH.user ? ' from your account and every device' : ' from this device') + '. Your login stays active.',
      okLabel: 'Delete projects'
    });
    if (!ok) return;
    state.activeId = null;
    updateRevisionAvailability();
    writeHistory([]);
    renderHistory();
    resetWorkspace();
    if (AUTH.user) {
      try {
        await cloudDeleteAllProjects();
        setSyncStatus('synced');
      } catch (err) {
        console.error('Delete all failed:', err);
        setSyncStatus('error');
      }
    }
    showToast('All projects deleted');
  });

  $('settings-delete-workspace')?.addEventListener('click', async () => {
    const ok = await askConfirm({
      title: 'Delete this workspace?',
      body: 'This deletes every project, resets preferences on this device and clears the local cache. Your login stays active.',
      okLabel: 'Delete workspace'
    });
    if (!ok) return;
    state.activeId = null;
    updateRevisionAvailability();
    writeHistory([]);
    resetWorkspace();
    if (AUTH.user) {
      try {
        await cloudDeleteAllProjects();
      } catch (err) {
        console.error('Workspace delete failed:', err);
        setSyncStatus('error');
      }
    }
    preferences = clonePrefs(DEFAULT_PREFS);
    applyPreferences();
    savePreferences();
    showToast('Workspace reset');
  });

  $('settings-menu')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const button = event.target.closest('[data-settings-target]');
    if (!button) return;
    event.preventDefault();
    openSettingsSection(button.getAttribute('data-settings-target'));
  });

  /* ---------- Profile wiring -------------------------------------------- */

  $('profile-sync-btn')?.addEventListener('click', () => els.authSyncNowBtn?.click());
  $('profile-export-btn')?.addEventListener('click', downloadProjectsBackup);
  $('profile-signout-btn')?.addEventListener('click', signOut);
  $('profile-clear-btn')?.addEventListener('click', () => $('settings-delete-projects')?.click());

  /* ---------- Presets, demo flow, guardrail & client review wiring ------- */

  $('preset-row')?.addEventListener('click', (event) => {
    const chip = event.target.closest('.preset-chip');
    if (!chip || state.isAnalysing) return;
    const key = chip.getAttribute('data-preset');
    if (key) toggleScopePreset(key);
  });

  document.querySelectorAll('.demo-step').forEach((button) => {
    button.addEventListener('click', () => {
      runDemoStep(button.getAttribute('data-demo-step'));
    });
  });

  $('diff-from-select')?.addEventListener('change', (event) => {
    const value = Number(event.target.value);
    if (!Number.isInteger(value)) return;
    state.diffFrom = value;
    if (state.guardrail) state.guardrail.from = value;
    state.diffTo = 'current';
    renderGuardrailPanel();
    saveCurrentProject();
  });

  $('diff-to-select')?.addEventListener('change', (event) => {
    state.diffTo = event.target.value || 'current';
    renderGuardrailPanel();
    saveCurrentProject();
  });

  const openScopeAgreement = () => {
    const ctx = agreementContext();
    if (!ctx) {
      showToast('Analyse or open a brief first');
      return;
    }
    previewScopeAgreement(ctx);
  };
  $('export-agreement-btn')?.addEventListener('click', openScopeAgreement);
  $('client-agreement-btn')?.addEventListener('click', openScopeAgreement);

  const clientCodeStatus = (message) => {
    const status = $('client-code-status');
    if (status) status.textContent = message;
  };

  $('client-view-btn')?.addEventListener('click', () => {
    if (!state.activeId) {
      showToast('Analyse or open a brief first');
      return;
    }
    loadClientViewPayload(workspaceClientPayload(), { fromWorkspace: true });
  });

  $('client-import-btn')?.addEventListener('click', () => {
    applyClientResponses();
  });

  $('client-summary-btn')?.addEventListener('click', () => {
    if (!state.activeId) {
      showToast('Analyse or open a brief first');
      return;
    }
    const payload = workspaceClientPayload();
    openArtifact({
      title: 'Client response & sign-off summary',
      sub: 'A copyable summary of answers, deliverable decisions and open follow-ups.',
      text: clientSummaryTextFromPayload(payload),
      filename: 'BriefReady-client-signoff-' + slugify(payload.title) + '.md'
    });
  });

  $('client-copy-code-btn')?.addEventListener('click', () => {
    if (!state.activeId) return;
    const code = encodeClientPayload(workspaceClientPayload());
    copyText(code, 'Response code copied');
    clientCodeStatus('Response code copied — send it to your client and paste their returned code here.');
  });

  $('client-copy-link-btn')?.addEventListener('click', () => {
    if (!state.activeId) return;
    const link = clientStateLink(workspaceClientPayload());
    copyText(link, 'Shareable client view link copied');
    clientCodeStatus('Shareable state link copied — it opens directly in client view.');
  });

  $('client-copy-json-btn')?.addEventListener('click', () => {
    if (!state.activeId) return;
    copyText(JSON.stringify(workspaceClientPayload(), null, 2), 'Structured JSON payload copied');
    clientCodeStatus('Structured JSON payload copied.');
  });

  const loadCodeFromWorkspace = () => {
    const input = $('client-code-input');
    const raw = input ? input.value : '';
    if (!raw.trim()) {
      clientCodeStatus('Paste a response code or state link first.');
      input?.focus();
      return;
    }
    const decoded = loadClientCodeRaw(raw);
    if (decoded) clientCodeStatus('Response loaded — review the summary, then choose Import Client Responses.');
  };
  $('client-load-code-btn')?.addEventListener('click', loadCodeFromWorkspace);
  $('client-code-input')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    loadCodeFromWorkspace();
  });

  const clientModeBody = $('client-mode-body');

  const rerenderClientModeKeepingScroll = () => {
    const y = window.scrollY;
    renderClientMode();
    try { window.scrollTo(0, y); } catch { /* ignore */ }
  };

  clientModeBody?.addEventListener('input', (event) => {
    const field = event.target.closest('[data-cm-field]');
    if (!field || !CLIENT_VIEW.payload) return;
    const payload = CLIENT_VIEW.payload;
    const kind = field.getAttribute('data-cm-field');
    if (kind === 'answer') {
      const index = field.getAttribute('data-cm-index');
      const value = field.value;
      if (value.trim()) payload.answers[index] = value;
      else delete payload.answers[index];
      const card = field.closest('.cm-q-card');
      if (card) {
        card.classList.toggle('is-answered', Boolean(value.trim()));
        const stateLabel = card.querySelector('.cm-q-state');
        if (stateLabel) stateLabel.textContent = value.trim() ? 'Answered' : 'Open';
      }
    } else if (kind === 'name') {
      payload.name = field.value;
    } else if (kind === 'note') {
      payload.note = field.value;
    }
    payload.updatedAt = new Date().toISOString();
    updateClientModeSummary();
    syncClientViewToWorkspace();
  });

  clientModeBody?.addEventListener('click', (event) => {
    if (!CLIENT_VIEW.payload) return;
    const payload = CLIENT_VIEW.payload;

    const statusBtn = event.target.closest('[data-cm-status]');
    if (statusBtn) {
      const index = statusBtn.getAttribute('data-cm-index');
      const status = statusBtn.getAttribute('data-cm-status');
      if (!index || !['approved', 'needs_adjustment', 'unsure'].includes(status)) return;
      if (payload.decisions[index] === status) {
        setText('cm-status-text', 'This deliverable is already marked ' + (status === 'needs_adjustment' ? 'Needs Adjustment' : status === 'unsure' ? 'Unsure / Question' : 'Approved') + '. Pick a different status to change it.');
        return;
      }
      payload.decisions[index] = status;
      payload.updatedAt = new Date().toISOString();
      rerenderClientModeKeepingScroll();
      updateClientModeSummary();
      syncClientViewToWorkspace();
      return;
    }

    const actionBtn = event.target.closest('[data-cm-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-cm-action');
    const setStatus = (message) => {
      updateClientModeSummary();
      setText('cm-status-text', message);
    };

    if (action === 'mark-all') {
      payload.decisions = {};
      (payload.checklist || []).forEach((_item, index) => { payload.decisions[index] = 'approved'; });
      payload.updatedAt = new Date().toISOString();
      rerenderClientModeKeepingScroll();
      updateClientModeSummary();
      syncClientViewToWorkspace();
      setStatus('All deliverables marked Approved. Review the sign-off details before sending the response back.');
    } else if (action === 'copy-summary') {
      copyText(clientSummaryTextFromPayload(payload), 'Client response summary copied');
      setStatus('Response summary copied — paste it into an email or message.');
    } else if (action === 'copy-code') {
      copyText(encodeClientPayload(payload), 'Response code copied');
      setStatus('Response code copied — send it to your freelancer to load and import.');
    } else if (action === 'copy-link') {
      copyText(clientStateLink(payload), 'State link copied');
      setStatus('State link copied — it reopens this client view with your saved answers.');
    } else if (action === 'copy-json') {
      copyText(JSON.stringify(payload, null, 2), 'Structured JSON payload copied');
      setStatus('JSON payload copied.');
    }
  });

  $('client-mode-exit')?.addEventListener('click', () => {
    const wasGuest = !CLIENT_VIEW.fromWorkspace;
    exitClientMode();
    if (wasGuest && !AUTH.user) showAuthGate();
  });

  /* ==========================================================================
     v1.8.3 — Reference workspace shell, cards, projects library & handoff
     ========================================================================== */

  const WS_AUTOSAVE_KEY = 'briefready.autosave.v1';
  try { workspaceAutoSave = localStorage.getItem(WS_AUTOSAVE_KEY) !== 'off'; } catch { workspaceAutoSave = true; }

  function wsStatusLabel(status) {
    if (status === 'Questions Sent') return 'Questions Sent — Awaiting client';
    if (status === 'Client Approved') return 'Client Approved — Ready';
    if (status === 'Revised') return 'Revised — Editable';
    if (status === 'Archived') return 'Archived';
    return 'Draft — Editable';
  }

  function wsStatusTone(status) {
    if (status === 'Client Approved') return 'green';
    if (status === 'Questions Sent') return 'amber';
    if (status === 'Revised') return 'purple';
    if (status === 'Archived') return 'gray';
    return 'green';
  }

  function wsVersionLabel() {
    const revs = state.revisions || [];
    if (!revs.length) return 'v1';
    const rev = revs[state.activeRevIdx >= 0 ? state.activeRevIdx : revs.length - 1];
    return (rev && rev.version) || ('v' + revs.length);
  }

  function renderWorkspaceChrome() {
    const signedIn = Boolean(AUTH.user);
    const user = AUTH.user || {};
    const name = user.username || 'Guest';
    setText('ws-account-name', signedIn ? name : 'Guest');
    setText('ws-account-role', signedIn ? (user.email || 'Product Designer') : 'Sign in to sync');
    setText('ws-account-avatar', initials(name));
    const accountBtn = $('ws-account-btn');
    if (accountBtn) accountBtn.setAttribute('aria-label', signedIn ? 'Open account menu for ' + name : 'Sign in to BriefReady');

    setText('ws-status-text', wsStatusLabel(state.status));
    const statusChip = $('ws-status-chip');
    if (statusChip) {
      statusChip.className = 'wsr-status-chip is-' + wsStatusTone(state.status);
      statusChip.setAttribute('aria-label', 'Project status: ' + state.status);
    }

    const saved = state.activeId ? readHistory().find((project) => project.id === state.activeId) : null;
    setText('ws-last-updated', saved && saved.updatedAt ? timeAgo(saved.updatedAt) : (state.activeId ? 'Just now' : 'Not saved yet'));

    const versionSelect = $('ws-version-select');
    if (versionSelect) {
      const revs = Array.isArray(state.revisions) ? state.revisions : [];
      versionSelect.innerHTML = '';
      if (!revs.length) {
        const opt = document.createElement('option');
        opt.value = '0';
        opt.textContent = 'v1';
        opt.selected = true;
        versionSelect.appendChild(opt);
      } else {
        revs.forEach((rev, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = rev.version || ('v' + (idx + 1));
          if (idx === (state.activeRevIdx >= 0 ? state.activeRevIdx : revs.length - 1)) opt.selected = true;
          versionSelect.appendChild(opt);
        });
      }
      versionSelect.disabled = revs.length <= 1;
    }
    setText('active-version-pill', wsVersionLabel());
    updateVersionBackButton();
    updateFollowUpButtons();

    const bellDot = $('ws-bell-dot');
    if (bellDot) bellDot.classList.toggle('hidden', !signedIn);
    const auto = $('ws-autosave-toggle');
    if (auto) auto.checked = workspaceAutoSave;

    const menu = $('ws-project-menu');
    if (menu && !menu.hidden) renderWsProjectMenu();
    const bellMenu = $('ws-bell-menu');
    if (bellMenu && !bellMenu.hidden) renderWsBellMenu();
  }

  function closeWsMenus() {
    ['ws-project-menu', 'ws-search-results', 'ws-bell-menu'].forEach((id) => {
      const node = $(id);
      if (node) node.hidden = true;
    });
    $('ws-project-menu-btn')?.setAttribute('aria-expanded', 'false');
    $('ws-bell-btn')?.setAttribute('aria-expanded', 'false');
  }

  function renderWsProjectMenu() {
    const menu = $('ws-project-menu');
    if (!menu) return;
    menu.innerHTML = '';
    const all = savedProjects();
    menu.appendChild(el('p', 'wsr-menu-label', 'Select a brief'));
    if (!all.length) {
      menu.appendChild(el('p', 'wsr-menu-empty', 'No saved briefs yet — analyse a request or start a new blank brief.'));
    } else {
      all.slice(0, 8).forEach((project) => {
        const isActive = project.id === state.activeId;
        const btn = el('button', 'wsr-menu-item' + (isActive ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        if (isActive) btn.setAttribute('aria-current', 'true');
        const title = String(project.title || 'Untitled brief');
        const ico = el('span', 'wsr-menu-item-ico', title.trim().charAt(0).toUpperCase() || 'B');
        const copy = el('span', 'wsr-menu-item-copy');
        copy.appendChild(el('span', 'wsr-menu-item-title', title));
        copy.appendChild(el('span', 'wsr-menu-item-meta', projectVersion(project) + ' · ' + pct(project.clarityPct) + '% clarity'));
        btn.appendChild(ico);
        btn.appendChild(copy);
        if (isActive) btn.appendChild(el('span', 'wsr-menu-item-check', '✓'));
        btn.addEventListener('click', () => {
          closeWsMenus();
          if (state.isAnalysing) return;
          loadSavedProject(project);
        });
        menu.appendChild(btn);
      });
    }
    const newBtn = el('button', 'wsr-menu-item wsr-menu-new');
    newBtn.type = 'button';
    newBtn.setAttribute('role', 'menuitem');
    newBtn.appendChild(el('span', 'wsr-menu-item-ico wsr-menu-new-ico', '+'));
    const newCopy = el('span', 'wsr-menu-item-copy');
    newCopy.appendChild(el('span', 'wsr-menu-item-title', 'New blank brief'));
    newCopy.appendChild(el('span', 'wsr-menu-item-meta', 'Start fresh from a client request'));
    newBtn.appendChild(newCopy);
    newBtn.addEventListener('click', () => {
      closeWsMenus();
      if (state.isAnalysing) return;
      startNewBrief();
      showToast('New blank brief ready');
    });
    menu.appendChild(newBtn);
  }

  function renderWsSearchResults() {
    const box = $('ws-search-results');
    const input = $('ws-ref-search');
    if (!box || !input) return;
    const raw = input.value.trim();
    const query = raw.toLowerCase();
    if (!query) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const matches = savedProjects().filter((project) =>
      String(project.title || '').toLowerCase().includes(query) ||
      String(project.domain || '').toLowerCase().includes(query) ||
      String(project.rawText || '').toLowerCase().includes(query)
    ).slice(0, 6);
    box.innerHTML = '';
    if (!matches.length) {
      box.appendChild(el('p', 'wsr-menu-empty', 'No briefs match “' + raw + '”.'));
    } else {
      matches.forEach((project) => {
        const btn = el('button', 'wsr-menu-item');
        btn.type = 'button';
        btn.setAttribute('role', 'option');
        btn.appendChild(el('span', 'wsr-menu-item-title', project.title || 'Untitled brief'));
        btn.appendChild(el('span', 'wsr-menu-item-meta', projectVersion(project) + ' · ' + pct(project.clarityPct) + '%'));
        btn.addEventListener('click', () => {
          box.hidden = true;
          if (state.isAnalysing) return;
          loadSavedProject(project);
        });
        box.appendChild(btn);
      });
    }
    box.hidden = false;
  }

  function renderWsBellMenu() {
    const menu = $('ws-bell-menu');
    if (!menu) return;
    menu.innerHTML = '';
    menu.appendChild(el('p', 'wsr-menu-label', 'Notifications'));
    const items = [];
    if (!AUTH.user) {
      items.push({
        text: 'Sign in to sync briefs and see client activity.',
        action: () => { closeWsMenus(); showAuthGate(); }
      });
    } else {
      const all = savedProjects();
      const openQ = all.reduce((sum, project) => sum + projectQuestions(project).length, 0);
      const low = all.filter((project) => pct(project.clarityPct) < 70).length;
      if (openQ) items.push({ text: openQ + ' open client question' + (openQ === 1 ? '' : 's') + ' across your briefs', action: () => { closeWsMenus(); showView('projects'); } });
      if (low) items.push({ text: low + ' brief' + (low === 1 ? '' : 's') + ' below 70% clarity', action: () => { closeWsMenus(); showView('workspace'); setTimeout(scrollToClarityPanel, 160); } });
      if (!items.length) items.push({ text: 'You’re all caught up — no open alerts.', action: () => closeWsMenus() });
    }
    items.forEach((item) => {
      const btn = el('button', 'wsr-menu-item');
      btn.type = 'button';
      btn.textContent = item.text;
      btn.addEventListener('click', item.action);
      menu.appendChild(btn);
    });
  }

  function activateWsTab(tab) {
    document.querySelectorAll('.wsr-tab').forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
  }

  function downloadWordBrief(ctx) {
    const htmlDoc = '<html><head><meta charset="utf-8"><title>' + escHtml(ctx.title || 'Brief') + '</title></head><body><pre style="font-family:Calibri,Arial,sans-serif;white-space:pre-wrap;font-size:12pt">' + escHtml(formatHandoff(ctx)) + '</pre></body></html>';
    const blob = new Blob([htmlDoc], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BriefReady-handoff-' + slugify(ctx.title) + '.doc';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast('Downloaded Word handoff');
  }

  function showQuoteSource() {
    if (currentView !== 'workspace') showView('workspace');
    const input = els.requestInput;
    if (!input) return;
    input.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'center' });
    input.focus({ preventScroll: true });
    const quote = state.quotes[0];
    if (quote) {
      const phrase = String(quote).replace(/^["“]|["”]$/g, '').slice(0, 48).toLowerCase();
      const idx = input.value.toLowerCase().indexOf(phrase);
      if (idx >= 0) {
        try { input.setSelectionRange(idx, idx + phrase.length); } catch { /* ignore */ }
      }
      showToast('Highlighted the source behind your first quote');
    } else {
      showToast('No quotes captured yet');
    }
  }

  $('ws-project-menu-btn')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const menu = $('ws-project-menu');
    if (!menu) return;
    const willOpen = menu.hidden;
    closeWsMenus();
    if (willOpen) {
      renderWsProjectMenu();
      menu.hidden = false;
      $('ws-project-menu-btn')?.setAttribute('aria-expanded', 'true');
    }
  });

  $('ws-bell-btn')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const menu = $('ws-bell-menu');
    if (!menu) return;
    const willOpen = menu.hidden;
    closeWsMenus();
    if (willOpen) {
      renderWsBellMenu();
      menu.hidden = false;
      $('ws-bell-btn')?.setAttribute('aria-expanded', 'true');
    }
  });

  $('ws-ref-search')?.addEventListener('input', () => {
    const value = $('ws-ref-search').value;
    const historySearch = $('history-search');
    if (historySearch) historySearch.value = value;
    renderHistory();
    renderWsSearchResults();
  });
  $('ws-ref-search')?.addEventListener('focus', renderWsSearchResults);
  $('ws-ref-search')?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeWsMenus(); return; }
    if (event.key === 'Enter') {
      const first = $('ws-search-results')?.querySelector('.wsr-menu-item');
      if (first) { event.preventDefault(); first.click(); }
    }
  });
  $('history-search')?.addEventListener('input', () => {
    const wsSearch = $('ws-ref-search');
    const value = $('history-search')?.value || '';
    if (wsSearch && wsSearch.value !== value) wsSearch.value = value;
  });

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      if (document.body.dataset.view !== 'workspace') return;
      event.preventDefault();
      const input = $('ws-ref-search');
      if (input) { input.focus(); input.select(); renderWsSearchResults(); }
    }
    if (event.key === 'Escape') closeWsMenus();
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.wsr-project-wrap, .wsr-search-wrap, .wsr-bell-wrap, .ws-proj-pop, .ws-proj-more')) {
      closeWsMenus();
      document.querySelectorAll('.ws-proj-pop').forEach((node) => node.classList.add('hidden'));
    }
  });

  function pulseSpotlight(el) {
    if (!el) return;
    el.classList.remove('is-spotlight');
    void el.offsetWidth;
    el.classList.add('is-spotlight');
    clearTimeout(el._spotlightTimer);
    el._spotlightTimer = setTimeout(() => el.classList.remove('is-spotlight'), 1300);
  }

  document.querySelectorAll('[data-ws-go]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const go = tab.getAttribute('data-ws-go');
      closeWsMenus();
      if (go === 'home') { showView('home'); return; }
      if (go === 'briefs') { showView('projects'); return; }
      if (document.body.dataset.view !== 'workspace') showView('workspace');
      activateWsTab(tab);
      if (go === 'templates') {
        setTimeout(() => {
          const samples = $('samples-panel');
          const presetBlock = document.querySelector('#request-card .ws-input-card .preset-block');
          const target = samples || presetBlock || $('preset-row');
          target?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'nearest' });
          pulseSpotlight(presetBlock);
          pulseSpotlight(samples);
          (samples?.querySelector('.scenario-btn, .sample-btn') || $('preset-row')?.querySelector('.preset-chip'))?.focus({ preventScroll: true });
          showToast('Templates & sample scenarios ready — pick one to load');
        }, 60);
      } else if (go === 'insights') {
        setTimeout(() => {
          setClarityBreakdownOpen(true);
          scrollToClarityPanel();
          const clarityCard = document.querySelector('.ws-main .ws-clarity') || document.querySelector('#view-workspace .ws-clarity');
          pulseSpotlight(clarityCard);
          showToast('Clarity insights & score breakdown opened');
        }, 80);
      }
    });
  });

  $('ws-share-btn')?.addEventListener('click', () => {
    closeWsMenus();
    $('share-btn')?.click();
  });

  $('version-back-latest')?.addEventListener('click', () => {
    if (state.revisions.length) switchRevision(state.revisions.length - 1);
  });

  $('ws-version-select')?.addEventListener('change', (event) => {
    const idx = Number(event.target.value);
    if (!Number.isInteger(idx) || idx < 0 || !switchRevision(idx)) {
      renderWorkspaceChrome();
    }
  });

  $('ws-autosave-toggle')?.addEventListener('change', (event) => {
    workspaceAutoSave = Boolean(event.target.checked);
    try { localStorage.setItem(WS_AUTOSAVE_KEY, workspaceAutoSave ? 'on' : 'off'); } catch { /* ignore */ }
    showToast(workspaceAutoSave ? 'Auto-save on — changes sync automatically' : 'Auto-save off — changes stay on this device until synced');
    if (workspaceAutoSave && AUTH.user && state.activeId) saveCurrentProject();
  });

  $('ws-account-btn')?.addEventListener('click', (event) => {
    event.stopPropagation();
    closeWsMenus();
    if (AUTH.user) openAccountModal();
    else showAuthGate();
  });

  $('ws-status-chip')?.addEventListener('click', () => {
    if (!state.activeId) {
      showToast('Analyse a request to set a brief status');
      return;
    }
    els.activeProjectStatus?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'center' });
    els.activeProjectStatus?.focus({ preventScroll: true });
    showToast('Status: ' + wsStatusLabel(state.status));
  });

  $('ws-view-all-projects')?.addEventListener('click', () => {
    closeWsMenus();
    showView('projects');
  });

  $('resolve-missing-btn')?.addEventListener('click', () => {
    if (state.isAnalysing) return;
    if (!state.missing.length) { showToast('No missing decisions to resolve'); return; }
    const row = $('list-missing')?.querySelector('.gap-row');
    if (!row) return;
    const buttons = row.querySelectorAll('.gap-actions .mini-btn');
    const resolve = Array.from(buttons).find((btn) => /resolve|record|clarify/i.test(btn.textContent || ''));
    if (resolve) resolve.click();
    row.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'center' });
  });

  $('show-quotes-source-btn')?.addEventListener('click', showQuoteSource);

  $('send-questions-btn')?.addEventListener('click', () => {
    if (!state.questions.length) { showToast('No open questions to send'); return; }
    const text = state.questions.map((item, index) => (index + 1) + '. ' + item).join('\n');
    copyText(text, 'Questions copied — ready to paste into an email');
  });

  $('ws-handoff-pdf')?.addEventListener('click', () => {
    if (!anyContext()) return;
    $('print-brief-btn')?.click();
  });
  $('ws-handoff-notion')?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) copyText(formatBriefMarkdown(ctx), 'Notion-ready Markdown copied');
  });
  $('ws-handoff-word')?.addEventListener('click', () => {
    const ctx = anyContext();
    if (ctx) downloadWordBrief(ctx);
  });
  $('ws-handoff-copy')?.addEventListener('click', () => {
    const share = currentShare();
    if (share) { copyText(shareUrl(share.token), 'Client link copied'); return; }
    if (!AUTH.user) { showToast('Sign in to publish a client link'); showAuthGate(); return; }
    $('share-panel')?.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'start' });
    showToast('Publish a client link to copy it here');
  });

  document.querySelectorAll('[data-edit-card]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.getAttribute('data-edit-card');
      if (key === 'quotes') { showQuoteSource(); return; }
      const card = button.closest('.brief-card');
      const list = card ? card.querySelector('.section-list') : null;
      const firstEditable = list ? list.querySelector('.edit-text, .check-text') : null;
      if (firstEditable) {
        firstEditable.focus();
        const row = firstEditable.closest('li') || firstEditable;
        row.scrollIntoView({ behavior: preferences.motion ? 'smooth' : 'auto', block: 'nearest' });
        try {
          const range = document.createRange();
          range.selectNodeContents(firstEditable);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        } catch { /* ignore */ }
        showToast('Editing ' + key + ' — type to update');
        return;
      }
      const add = card ? card.querySelector('[data-add]') : null;
      if (add) add.click();
      else showToast('Analyse a brief before editing its sections');
    });
  });

  /* ---------- Global keyboard & lifecycle -------------------------------- */

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (els.confirmModal && !els.confirmModal.hidden) {
      settleConfirm(false);
      settleInfoCancelVisibility();
      return;
    }
    if (els.textModal && !els.textModal.hidden) {
      closeArtifact();
      return;
    }
    if (els.voiceModal && !els.voiceModal.hidden) {
      closeVoiceModal();
      return;
    }
    if (els.accountModal && !els.accountModal.hidden) {
      closeAccountModal();
      return;
    }
    closeSidebar({ restoreFocus: true });
  });

  window.addEventListener('popstate', (event) => {
    const entry = event.state && event.state.briefReady ? event.state : null;
    if (entry && entry.base) {
      const target = currentView !== 'home' ? 'home' : currentView;
      showView(target, { history: 'none', updateHash: true });
      try {
        history.pushState({ briefReady: true, view: target, guard: true }, '', '#' + target);
      } catch { /* ignore */ }
      return;
    }
    const fromState = entry && VIEW_META[entry.view] ? entry.view : '';
    const fromHash = location.hash.replace('#', '');
    const name = VIEW_META[fromState] ? fromState : (VIEW_META[fromHash] ? fromHash : 'home');
    showView(name, { history: 'none', updateHash: false });
  });

  window.addEventListener('hashchange', () => {
    const name = location.hash.replace('#', '');
    if (VIEW_META[name]) showView(name, { history: 'none', updateHash: false });
  });
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      loadLocalHistoryOnce();
      renderHistory();
      renderAppSurface();
    }
    if (event.key === PREFS_KEY) {
      loadPreferences();
    }
  });

  window.addEventListener('pagehide', () => {
    if (!AUTH.user) return;
    if (!state.activeId || !state.rawText.trim()) return;
    clearTimeout(AUTH.syncTimer);
    try {
      const payload = JSON.stringify({ project: buildProjectEntry() });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/data/project', new Blob([payload], { type: 'application/json' }));
      }
    } catch { /* ignore */ }
  });

  // System theme changes while "system" is selected
  if (window.matchMedia) {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (preferences.theme === 'system') applyTheme();
    };
    if (query.addEventListener) query.addEventListener('change', onChange);
    else if (query.addListener) query.addListener(onChange);
  }

  // Settings menu active state on scroll
  if ('IntersectionObserver' in window) {
    const cards = Array.from(document.querySelectorAll('#view-settings .settings-card'));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        document.querySelectorAll('#settings-menu button[data-settings-target]').forEach((button) => {
          button.classList.toggle('is-active', button.getAttribute('data-settings-target') === entry.target.id);
        });
      });
    }, { rootMargin: '-30% 0px -60% 0px', threshold: 0 });
    cards.forEach((card) => observer.observe(card));
  }

  /* ---------- Boot ------------------------------------------------------- */

  updateCharCount();
  loadLocalHistoryOnce();
  renderHistory();
  loadPreferences();
  renderPresetKit();
  renderAnalysisNotice();
  let bootClientPayload = null;
  try {
    const bootParams = new URLSearchParams(location.search);
    const bootCode = bootParams.get('clientReview');
    if (bootCode) {
      pendingClientCode = bootCode;
      bootClientPayload = decodeClientPayload(bootCode).payload;
    }
  } catch (err) {
    pendingClientCode = '';
    showToast((err && err.message) || 'That client review link could not be opened');
    try {
      const clean = new URL(location.href);
      clean.searchParams.delete('clientReview');
      history.replaceState(null, '', clean.pathname + (clean.search ? clean.search : '') + (clean.hash || '#workspace'));
    } catch { /* ignore */ }
  }
  const hashView = location.hash.replace('#', '');
  const initialView = VIEW_META[hashView] ? hashView : 'home';
  try {
    // Keep a same-document entry beneath the first screen so Back always lands
    // on an in-app history entry before it can ever leave the SPA.
    history.replaceState({ briefReady: true, view: initialView, base: true }, '', location.href);
    history.pushState({ briefReady: true, view: initialView, guard: true }, '', location.href);
  } catch { /* ignore */ }
  showView(initialView, { keepScroll: true, history: 'none' });
  try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
  if (bootClientPayload) loadClientViewPayload(bootClientPayload, { fromWorkspace: false });
  renderAppSurface();
  setAuthMode('signin');
  renderSettingsStatus('saved');
  animateAuthRing();
  checkHealth();
  initAccounts();
})();
