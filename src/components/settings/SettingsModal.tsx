import {
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { resetRealData } from '../../db/seed';
import {
  clearApiOverrides,
  getApiConfig,
  hasLocalOverride,
  isEnvConfigured,
  saveApiConfig,
  type ThemeMode,
} from '../../services/config';
import { PALETTES, type PaletteId } from '../../services/palettes';
import {
  getCurrentPushSubscription,
  getPushSupport,
  sendTestPush,
  subscribeToPush,
  unsubscribeFromPush,
  type PushSupportInfo,
} from '../../services/pushNotifications';
import {
  clearSyncQueue,
  exportBackupJson,
  importBackupJson,
  refreshConfigState,
  syncNow,
  testConnection,
} from '../../services/syncEngine';
import type { SyncStatusState } from '../../types';
import { toDateKey } from '../../utils/date';
import { IOSSwitch } from '../ios/IOSSwitch';
import { ModalSheet } from '../layout/ModalSheet';

interface SettingsModalProps {
  open: boolean;
  theme: ThemeMode;
  palette: PaletteId;
  syncStatus: SyncStatusState;
  onClose: () => void;
  onToggleTheme: () => void;
  onSelectPalette: (id: PaletteId) => void;
  onNotify: (msg: string) => void;
  onDataReset?: () => void;
}

export function SettingsModal({
  open,
  theme,
  palette,
  syncStatus,
  onClose,
  onToggleTheme,
  onSelectPalette,
  onNotify,
  onDataReset,
}: SettingsModalProps) {
  const [apiUrl, setApiUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [testing, setTesting] = useState(false);
  const [pushSupport, setPushSupport] = useState<PushSupportInfo>(() => getPushSupport());
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const cfg = getApiConfig();
    setApiUrl(cfg.url);
    setApiToken(cfg.token);
    setTestResult(null);
    setPushFeedback(null);
    const info = getPushSupport();
    setPushSupport(info);
    if (info.supported) {
      void getCurrentPushSubscription().then((sub) => setPushEnabled(Boolean(sub)));
    } else {
      setPushEnabled(false);
    }
  }, [open]);

  const handleTogglePush = async (next: boolean) => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      const res = next ? await subscribeToPush() : await unsubscribeFromPush();
      setPushFeedback(res);
      setPushSupport(getPushSupport());
      if (res.ok) {
        setPushEnabled(next);
        onNotify(res.message);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushTesting(true);
    setPushFeedback(null);
    try {
      const res = await sendTestPush();
      setPushFeedback(res);
    } finally {
      setPushTesting(false);
    }
  };

  const handleSaveApi = () => {
    saveApiConfig(apiUrl, apiToken);
    refreshConfigState();
    setTestResult({ ok: true, message: 'Configuration enregistrée localement.' });
    onNotify('Configuration API enregistrée.');
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testConnection(apiUrl, apiToken);
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const handleExport = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-backup-${toDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Backup JSON téléchargé.');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importBackupJson(text);
    onNotify(res.message);
    e.target.value = '';
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Réglages"
      bgMode="grouped"
    >
      <div className="space-y-6">
        {/* Section: Apparence */}
        <section className="space-y-1.5">
          <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Apparence
          </h3>
          <div className="ios-group">
            <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#5856D6] text-white">
                  <Moon className="h-4 w-4" />
                </span>
                <span className="text-[15.5px] font-normal">Mode sombre OLED</span>
              </div>
              <IOSSwitch
                checked={theme === 'dark'}
                onChange={() => onToggleTheme()}
                ariaLabel="Activer le mode sombre"
              />
            </div>

            <div className="ios-hairline ml-[56px]" />

            <div className="p-4 space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#FF2D55] text-white">
                  <Palette className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[15.5px] font-normal">Palette de couleurs</p>
                  <p className="text-[12px] text-[#8E8E93]">
                    Palettes Apple iOS 18 & ambiances
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                {PALETTES.map((p) => {
                  const active = p.id === palette;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPalette(p.id)}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition active:scale-[0.98] ${
                        active
                          ? 'bg-accent/15 ring-1.5 ring-accent'
                          : 'bg-bg-light dark:bg-fill-dark'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex -space-x-1 shrink-0">
                          {p.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="h-4 w-4 rounded-full ring-1 ring-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold leading-tight">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-[#8E8E93]">{p.tagline}</p>
                        </div>
                      </div>
                      {active && <Check className="h-4 w-4 shrink-0 text-accent" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section: Notifications */}
        <section className="space-y-1.5">
          <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Notifications
          </h3>
          <div className="ios-group">
            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-[7px] bg-[#FF3B30] text-white">
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15.5px] font-normal leading-tight">Rappels iPhone (Push)</p>
                  <p className="text-[11.5px] text-[#8E8E93] truncate">
                    {pushSupport.iosNeedsInstall
                      ? 'Ajoute Cadence à l’écran d’accueil'
                      : !pushSupport.supported
                        ? 'Non supporté sur ce navigateur'
                        : !pushSupport.vapidConfigured
                          ? 'Clé VAPID manquante sur Vercel'
                          : pushSupport.permission === 'denied'
                            ? 'Bloqué dans Réglages iOS → Cadence'
                            : pushEnabled
                              ? 'Actif sur cet appareil'
                              : 'Désactivé'}
                  </p>
                </div>
              </div>
              <IOSSwitch
                checked={pushEnabled}
                disabled={
                  pushBusy ||
                  !pushSupport.supported ||
                  !pushSupport.vapidConfigured ||
                  (!pushEnabled && pushSupport.permission === 'denied')
                }
                onChange={(next) => void handleTogglePush(next)}
                ariaLabel="Activer les notifications push"
              />
            </div>

            {pushEnabled && (
              <>
                <div className="ios-hairline ml-[56px]" />
                <div className="px-4 py-2.5">
                  <button
                    type="button"
                    disabled={pushTesting}
                    onClick={() => void handleTestPush()}
                    className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-accent/15 px-3 text-[13px] font-semibold text-accent active:opacity-70 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{pushTesting ? 'Envoi…' : 'Envoyer une notification test'}</span>
                  </button>
                </div>
              </>
            )}

            {pushFeedback && (
              <div className="px-4 pb-3">
                <p
                  className={`rounded-xl px-3 py-2 text-[12px] font-medium ${
                    pushFeedback.ok
                      ? 'bg-success/15 text-success'
                      : 'bg-[#FF453A]/15 text-[#FF453A]'
                  }`}
                >
                  {pushFeedback.message}
                </p>
              </div>
            )}
          </div>
          <p className="px-4 text-[11.5px] leading-snug text-[#8E8E93]">
            {pushSupport.iosNeedsInstall
              ? 'Sur iPhone, ouvre Cadence depuis Safari → Partager → Sur l’écran d’accueil pour recevoir les notifications.'
              : 'Rappel 15 min avant chaque RDV, alertes mails / actions IA, brief à 8h30 et bilan à 19h00.'}
          </p>
        </section>

        {/* Section: Synchronisation */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-4">
            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Synchronisation Google Sheets
            </h3>
            {hasLocalOverride() && (
              <button
                type="button"
                onClick={() => {
                  clearApiOverrides();
                  refreshConfigState();
                  const cfg = getApiConfig();
                  setApiUrl(cfg.url);
                  setApiToken(cfg.token);
                  setTestResult(null);
                }}
                className="text-[12px] font-medium text-[#FF453A]"
              >
                Réinit.
              </button>
            )}
          </div>

          <div className="ios-group p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#0A84FF] text-white">
                <Cloud className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[15px] font-medium">API Apps Script</p>
                <p className="text-[12px] text-[#8E8E93]">
                  {isEnvConfigured()
                    ? hasLocalOverride()
                      ? 'Surcharge locale active'
                      : 'Configuré via .env'
                    : apiUrl
                      ? 'Configuré localement'
                      : 'Mode Démo locale'}
                </p>
              </div>
            </div>

            <input
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              aria-label="URL Web App Apps Script"
              className="min-h-[44px] w-full rounded-xl bg-bg-light px-3 text-[13px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
            />

            <div className="flex gap-2">
              <input
                type={showToken ? 'text' : 'password'}
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="VITE_API_TOKEN"
                aria-label="Token secret"
                className="min-h-[44px] flex-1 rounded-xl bg-bg-light px-3 text-[13px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label="Afficher ou masquer le token"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-bg-light text-[#8E8E93] dark:bg-fill-dark"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveApi}
                className="min-h-[42px] rounded-xl bg-accent px-3 text-[13px] font-semibold text-accent-fg active:opacity-80"
              >
                Enregistrer
              </button>
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="min-h-[42px] rounded-xl bg-bg-light px-3 text-[13px] font-semibold active:opacity-70 dark:bg-fill-dark"
              >
                {testing ? 'Test…' : 'Tester'}
              </button>
            </div>

            {testResult && (
              <p
                className={`rounded-xl px-3 py-2 text-[12px] font-medium ${
                  testResult.ok
                    ? 'bg-success/15 text-success'
                    : 'bg-[#FF453A]/15 text-[#FF453A]'
                }`}
              >
                {testResult.message}
              </p>
            )}

            <div className="ios-hairline" />

            <div className="flex items-center justify-between text-[12px] text-[#8E8E93] tabular-nums">
              <span>File en attente : {syncStatus.pendingCount}</span>
              <span>
                {syncStatus.lastSyncAt
                  ? `Dernière : ${new Date(syncStatus.lastSyncAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'Jamais synchronisé'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncStatus.isSyncing}
                onClick={async () => {
                  const res = await syncNow(true);
                  onNotify(res.message);
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-accent/15 px-3 text-[13px] font-semibold text-accent active:opacity-70 disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`}
                />
                <span>Synchroniser</span>
              </button>

              <button
                type="button"
                disabled={syncStatus.pendingCount === 0}
                onClick={async () => {
                  await clearSyncQueue();
                  onNotify('File de synchronisation vidée.');
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-bg-light px-3 text-[13px] font-medium text-[#8E8E93] active:opacity-70 disabled:opacity-40 dark:bg-fill-dark"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Vider file</span>
              </button>
            </div>
          </div>
        </section>

        {/* Section: Sauvegarde & Données */}
        <section className="space-y-1.5">
          <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Données locales
          </h3>
          <div className="ios-group">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="flex min-h-[50px] w-full items-center gap-3 px-4 text-left transition active:bg-black/5 dark:active:bg-white/5"
            >
              <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#30D158] text-white">
                <Download className="h-4 w-4" />
              </span>
              <span className="text-[15.5px] text-accent font-medium">
                Exporter un backup JSON
              </span>
            </button>

            <div className="ios-hairline ml-[56px]" />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[50px] w-full items-center gap-3 px-4 text-left transition active:bg-black/5 dark:active:bg-white/5"
            >
              <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#FF9F0A] text-white">
                <Upload className="h-4 w-4" />
              </span>
              <span className="text-[15.5px] text-accent font-medium">
                Importer un backup JSON
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />

            <div className="ios-hairline ml-[56px]" />

            <button
              type="button"
              onClick={async () => {
                await resetRealData();
                onNotify('Données réelles rechargées.');
                onDataReset?.();
              }}
              className="flex min-h-[50px] w-full items-center gap-3 px-4 text-left transition active:bg-black/5 dark:active:bg-white/5"
            >
              <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#FF453A] text-white">
                <RotateCcw className="h-4 w-4" />
              </span>
              <span className="text-[15.5px] text-[#FF3B30] dark:text-[#FF453A]">
                Réinitialiser avec mes données réelles
              </span>
            </button>
          </div>
        </section>

        {/* V2 Readiness */}
        <div className="flex items-center gap-2.5 px-2 text-[12px] text-[#8E8E93]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>
            Web Push & Assistant Gemini actifs · prêt pour Apple Santé.
          </span>
        </div>
      </div>
    </ModalSheet>
  );
}
