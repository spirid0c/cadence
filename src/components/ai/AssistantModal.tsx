import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  Mic,
  Sparkles,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  blobToBase64,
  pickSupportedAudioMimeType,
  sendAiMessage,
  type AiActionResult,
} from '../../services/aiAssistant';
import { generateId } from '../../utils/id';
import { IOSSpinner } from '../ios/IOSSpinner';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isVoice?: boolean;
  actions?: AiActionResult[];
  isError?: boolean;
}

interface AssistantModalProps {
  open: boolean;
  isOnline: boolean;
  isConfigured: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

const SUGGESTIONS = [
  'Résume ma journée et mes priorités',
  'Ajoute "Prendre RDV dentiste" à planifier',
  'Déplace "Passer à la banque" à demain 10:00',
  'Note 3 séries de Dips lestés 45 kg × 6',
];

export function AssistantModal({
  open,
  isOnline,
  isConfigured,
  onClose,
  onOpenSettings,
}: AssistantModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const stopMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      if (isRecording && mediaRecorderRef.current) {
        cancelledRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
        setIsRecording(false);
      }
      stopMediaTracks();
      return;
    }
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isRecording, onClose]);

  useEffect(() => {
    if (!isRecording) {
      setRecordSec(0);
      return;
    }
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(130, el.scrollHeight)}px`;
  }, [input]);

  const dispatchText = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sending) return;

    setMicError(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await sendAiMessage({ text: clean });
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: 'assistant',
            text: res.error || 'Une erreur est survenue.',
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: 'assistant',
            text: res.reply || "C'est fait !",
            actions: res.actions,
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  };

  const dispatchAudio = async (blob: Blob, mimeType: string) => {
    const userMsgId = generateId();
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: 'Message vocal envoyé…',
        isVoice: true,
      },
    ]);
    setSending(true);

    try {
      const audioBase64 = await blobToBase64(blob);
      const cleanMime = (mimeType || blob.type || 'audio/mp4').split(';')[0];
      const res = await sendAiMessage({ audioBase64, mimeType: cleanMime });

      if (res.transcript) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMsgId ? { ...m, text: res.transcript! } : m
          )
        );
      }

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: 'assistant',
            text: res.error || 'Impossible de traiter le message vocal.',
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: 'assistant',
            text: res.reply || "C'est fait !",
            actions: res.actions,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Erreur lors de la lecture de l’audio.',
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    setMicError(null);
    if (sending) return;
    if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
      setMicError('L’enregistrement vocal n’est pas supporté par ce navigateur.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        stopMediaTracks();
        setIsRecording(false);
        if (!wasCancelled && blob.size > 0) {
          void dispatchAudio(blob, recordedType);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      stopMediaTracks();
      setMicError('Accès au micro refusé. Autorise le micro dans les réglages Safari.');
    }
  };

  const stopRecording = (cancel = false) => {
    if (!mediaRecorderRef.current) return;
    cancelledRef.current = cancel;
    try {
      mediaRecorderRef.current.stop();
    } catch {
      stopMediaTracks();
      setIsRecording(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void dispatchText(input);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void dispatchText(input);
    }
  };

  if (!open) return null;

  const formatRecTime = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Assistant Gemini"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex h-[86dvh] w-full max-w-md flex-col rounded-t-[26px] bg-bg-light shadow-2xl dark:bg-bg-dark sm:h-[78dvh] sm:rounded-[26px]"
      >
        <div className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-slate-300 dark:bg-white/25 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[0.5px] border-line-light/70 px-4 py-3 dark:border-[#545458]/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold tracking-tight truncate">
                Assistant Gemini
              </h2>
              <p className="text-[11.5px] text-[#8E8E93] truncate">
                Texte, plan collé ou voix
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && !sending && (
              <button
                type="button"
                onClick={() => setMessages([])}
                aria-label="Effacer la conversation"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-fill-light text-[#8E8E93] transition active:opacity-60 dark:bg-fill-dark"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-fill-light text-slate-600 transition active:opacity-60 dark:bg-fill-dark dark:text-slate-300"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* Status warnings */}
        {(!isOnline || !isConfigured) && (
          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FF9F0A]/15 px-3 py-2 text-[12px] text-[#FF9F0A]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              {!isOnline
                ? 'Hors ligne — connexion requise pour Gemini.'
                : 'Connecte ton Apps Script dans Réglages.'}
            </span>
            {!isConfigured && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="shrink-0 font-semibold underline"
              >
                Ouvrir
              </button>
            )}
          </div>
        )}

        {/* Message thread */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="text-[16px] font-semibold">
                Que veux-tu planifier ?
              </p>
              <p className="mt-1 max-w-[260px] text-[13px] text-[#8E8E93]">
                Écris une demande, colle un plan complet ou utilise le micro. Je mets à jour ton Sheet automatiquement.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isOnline || !isConfigured || sending}
                    onClick={() => void dispatchText(s)}
                    className="min-h-[36px] rounded-full bg-card-light px-3.5 py-1.5 text-[12.5px] font-medium text-slate-700 transition active:scale-95 disabled:opacity-40 dark:bg-card-dark dark:text-white/90"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-snug whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-accent text-accent-fg'
                      : m.isError
                        ? 'rounded-bl-sm bg-[#FF453A]/15 text-[#FF453A]'
                        : 'rounded-bl-sm bg-card-light text-slate-900 dark:bg-card-dark dark:text-white'
                  }`}
                >
                  {m.isVoice && (
                    <span className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold opacity-80">
                      <Mic className="h-3 w-3" />
                      Vocal
                    </span>
                  )}
                  <p>{m.text}</p>
                </div>

                {m.actions && m.actions.length > 0 && (
                  <div className="mt-1.5 flex max-w-[88%] flex-col gap-1">
                    {m.actions.map((act, idx) => (
                      <div
                        key={idx}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[12px] font-medium ${
                          act.ok
                            ? 'bg-success/15 text-success'
                            : 'bg-[#FF453A]/15 text-[#FF453A]'
                        }`}
                      >
                        {act.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="leading-tight">{act.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-card-light px-3.5 py-2.5 text-[13.5px] text-[#8E8E93] dark:bg-card-dark">
                <IOSSpinner size={15} className="text-accent" />
                <span>Gemini réfléchit…</span>
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-[0.5px] border-line-light/70 bg-bg-light px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-[#545458]/50 dark:bg-bg-dark">
          {micError && (
            <p className="mb-2 px-1 text-[12px] font-medium text-[#FF453A]">
              {micError}
            </p>
          )}

          {isRecording ? (
            <div className="flex min-h-[46px] items-center justify-between gap-2 rounded-2xl bg-[#FF453A]/15 px-3 py-1.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#FF453A]" />
                <span className="font-rounded text-[14px] font-bold text-[#FF453A] tabular-nums">
                  {formatRecTime(recordSec)}
                </span>
                <span className="text-[12.5px] text-[#FF453A]/85">Écoute en cours…</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  aria-label="Annuler l'enregistrement"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-slate-700 dark:bg-fill-dark dark:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  aria-label="Envoyer l'enregistrement"
                  className="flex h-9 items-center gap-1.5 rounded-full bg-[#FF453A] px-3.5 text-[12.5px] font-semibold text-white active:opacity-80"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Envoyer</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-1.5 rounded-2xl bg-card-light p-1.5 pl-3.5 dark:bg-card-dark"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                disabled={!isOnline || !isConfigured || sending}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Écris, colle un plan ou parle…"
                aria-label="Message pour Gemini"
                className="max-h-[130px] min-h-[34px] flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-snug outline-none placeholder:text-[#8E8E93] disabled:opacity-50"
              />

              <button
                type="button"
                disabled={!isOnline || !isConfigured || sending}
                onClick={() => void startRecording()}
                aria-label="Commande vocale"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill-light text-accent transition active:scale-90 disabled:opacity-40 dark:bg-fill-dark"
              >
                <Mic className="h-[18px] w-[18px]" />
              </button>

              <button
                type="submit"
                disabled={!isOnline || !isConfigured || sending || !input.trim()}
                aria-label="Envoyer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition active:scale-90 disabled:opacity-35"
              >
                <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.5} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
