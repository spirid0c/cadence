import { Bot, Check, Mail, Sparkles, X } from 'lucide-react';
import { resolveAgentAction } from '../../services/syncEngine';
import type { AgentAction } from '../../types';
import { ModalSheet } from '../layout/ModalSheet';

interface AgentInboxDrawerProps {
  open: boolean;
  actions: AgentAction[];
  onClose: () => void;
}

interface ParsedPayload {
  to?: string;
  subject?: string;
  preview?: string;
}

function parsePayload(raw: string): ParsedPayload | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as ParsedPayload;
    if (obj && typeof obj === 'object') return obj;
    return null;
  } catch {
    return null;
  }
}

export function AgentInboxDrawer({ open, actions, onClose }: AgentInboxDrawerProps) {
  const pending = actions.filter((a) => a.status === 'pending');
  const history = actions
    .filter((a) => a.status !== 'pending')
    .sort((a, b) => (b.resolved_at || b.created_at).localeCompare(a.resolved_at || a.created_at))
    .slice(0, 5);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Inbox Agent"
      subtitle="Validation des automatisations V2 / V3"
    >
      <div className="space-y-4">
        {pending.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-light bg-slate-50/70 px-5 py-8 text-center dark:border-line-dark dark:bg-bg-dark/60">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/12 text-accent">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Aucune action en attente
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Les automatisations V2/V3 (check-ins bien-être, propositions d’e-mails Gmail ou
              actions d’agent IA à valider) apparaîtront ici.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map((item) => {
              const payload = parsePayload(item.payload_json);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-line-light bg-slate-50/80 p-3.5 dark:border-line-dark dark:bg-bg-dark"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
                        {item.type.includes('mail') ? (
                          <Mail className="h-4 w-4" />
                        ) : (
                          <Bot className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                          {item.type || 'Action IA'}
                        </span>
                        <h4 className="text-sm font-semibold leading-snug">
                          {item.title}
                        </h4>
                      </div>
                    </div>
                  </div>

                  {payload ? (
                    <div className="mt-2.5 space-y-1 rounded-xl border border-line-light bg-white p-2.5 text-xs text-slate-600 dark:border-line-dark dark:bg-card-dark dark:text-slate-300">
                      {payload.to && (
                        <p>
                          <span className="font-semibold text-slate-400">À : </span>
                          {payload.to}
                        </p>
                      )}
                      {payload.subject && (
                        <p>
                          <span className="font-semibold text-slate-400">Objet : </span>
                          {payload.subject}
                        </p>
                      )}
                      {payload.preview && (
                        <p className="pt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                          {payload.preview}
                        </p>
                      )}
                    </div>
                  ) : (
                    item.payload_json && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 break-words">
                        {item.payload_json}
                      </p>
                    )
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void resolveAgentAction(item.id, 'rejected')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line-light bg-white text-xs font-semibold text-slate-600 transition active:scale-95 dark:border-line-dark dark:bg-card-dark dark:text-slate-300"
                    >
                      <X className="h-4 w-4 text-rose-500" />
                      <span>Rejeter</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveAgentAction(item.id, 'approved')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-success text-xs font-bold text-bg-dark transition active:scale-95"
                    >
                      <Check className="h-4 w-4" strokeWidth={2.8} />
                      <span>Approuver</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {history.length > 0 && (
          <div className="space-y-2 border-t border-line-light pt-3 dark:border-line-dark">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Historique récent
            </p>
            <div className="space-y-1.5">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line-light/70 px-3 py-2 text-xs dark:border-line-dark/70"
                >
                  <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                    {item.title}
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      item.status === 'approved' || item.status === 'executed'
                        ? 'bg-success/15 text-success'
                        : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    {item.status === 'approved'
                      ? 'Approuvé'
                      : item.status === 'executed'
                        ? 'Exécuté'
                        : 'Rejeté'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
