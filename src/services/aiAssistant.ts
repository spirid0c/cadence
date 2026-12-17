import { getApiConfig } from './config';
import { syncNow } from './syncEngine';

export interface AiActionResult {
  type: string;
  ok: boolean;
  label: string;
  error?: string;
}

export interface AiChatResponse {
  ok: boolean;
  reply?: string;
  transcript?: string;
  actions?: AiActionResult[];
  error?: string;
}

export interface AiChatRequest {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
}

export async function sendAiMessage(req: AiChatRequest): Promise<AiChatResponse> {
  if (!navigator.onLine) {
    return {
      ok: false,
      error: 'L’assistant Gemini nécessite une connexion Internet.',
    };
  }

  const cfg = getApiConfig();
  if (!cfg.url) {
    return {
      ok: false,
      error: 'Configure d’abord ton URL Apps Script dans Réglages.',
    };
  }

  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify({
        token: cfg.token,
        action: 'ai_chat',
        text: req.text,
        audioBase64: req.audioBase64,
        mimeType: req.mimeType,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        error: `Erreur HTTP (${res.status}) lors de l’appel à l’assistant.`,
      };
    }

    const json = (await res.json()) as AiChatResponse;
    if (!json.ok) {
      return {
        ok: false,
        error: json.error || 'Réponse invalide de l’assistant.',
      };
    }

    // Refresh IndexedDB immediately when at least one action modified the Sheet
    if (Array.isArray(json.actions) && json.actions.some((a) => a.ok)) {
      await syncNow(false);
    }

    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau lors de l’appel Gemini.',
    };
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes('base64,') ? result.split('base64,')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Impossible de lire l’enregistrement audio.'));
    reader.readAsDataURL(blob);
  });
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}
