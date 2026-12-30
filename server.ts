import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const DEFAULT_LIVE_MODEL = 'gemini-4-live';
const DEFAULT_LIVE_VOICE = 'Aoede';

const ALLOWED_LIVE_MODELS = new Set([
  'gemini-4-live',
  'gemini-4-live-translate',
  'gemini-3.5-transcribe-live',
]);

// Dedicated module-scope Live API client using v1beta (required for BidiGenerateContent).
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const LIVE_TOOLS: Array<{ functionDeclarations: FunctionDeclaration[] }> = [
  {
    functionDeclarations: [
      {
        name: 'delegate_to_agent',
        description:
          'Delegates an operational task to one of the 11 specialist agents. J.A.R.V.E.S never executes tasks directly.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            agent_name: {
              type: Type.STRING,
              description:
                'Exact agent name: Alexa, Friday, Nova, Spaido, Orion, Vesper, Kael, Lyra, Echo, Atlas, or Pip.',
            },
            task: {
              type: Type.STRING,
              description: 'Clear summary of the task requested by Boss.',
            },
            payload: {
              type: Type.OBJECT,
              description: 'Structured metadata such as command, recipient, query, or urgency.',
            },
          },
          required: ['agent_name', 'task'],
        },
      },
      {
        name: 'trigger_agent_assembly',
        description: 'Triggers the full sequential 11-agent roll-call assembly immediately.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            language: {
              type: Type.STRING,
              description: 'Mirrored language code: bn, en, or hi.',
            },
          },
        },
      },
    ],
  },
];

function normalizeLiveModel(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) {
    return DEFAULT_LIVE_MODEL;
  }
  const stripped = input.trim().replace(/^models\//, '');
  if (ALLOWED_LIVE_MODELS.has(stripped)) {
    return stripped;
  }
  // Allow versioned/custom Gemini live model identifiers safely while blocking arbitrary paths.
  if (/^gemini-[a-z0-9.-]+live[a-z0-9.-]*$/i.test(stripped)) {
    return stripped;
  }
  return DEFAULT_LIVE_MODEL;
}

function normalizeVoiceName(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_LIVE_VOICE;
  const cleaned = input.trim();
  if (/^[A-Za-z0-9_-]{2,64}$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_LIVE_VOICE;
}

function isSameOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
    const requestHost = req.headers.host;
    return originHost === forwardedHost || originHost === requestHost;
  } catch {
    return false;
  }
}

function safeSendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use('/api', express.json({ limit: '1mb' }));

  app.get('/api/gemini/status', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
      configured,
      liveModel: DEFAULT_LIVE_MODEL,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
  });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/api/gemini/live') {
      return;
    }

    if (!isSameOrigin(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let connecting = false;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (rawData) => {
      if (closed) return;

      let message: Record<string, any>;
      try {
        message = JSON.parse(rawData.toString());
      } catch {
        safeSendJson(clientWs, {
          error: { code: 400, message: 'Invalid JSON payload sent to Live voice bridge.' },
        });
        return;
      }

      // First message initializes the server-side Gemini Live session.
      if (!session && !connecting) {
        if (message.type !== 'setup') {
          safeSendJson(clientWs, {
            error: { code: 400, message: 'Expected setup message before streaming audio.' },
          });
          return;
        }

        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
          safeSendJson(clientWs, {
            error: {
              code: 500,
              message:
                'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable real-time Live voice.',
            },
          });
          clientWs.close(1011, 'Server key missing');
          return;
        }

        connecting = true;
        const model = normalizeLiveModel(message.model);
        const voiceName = normalizeVoiceName(message.voiceName);
        const systemInstruction =
          typeof message.systemInstruction === 'string' && message.systemInstruction.trim()
            ? message.systemInstruction.slice(0, 16000)
            : 'You are J.A.R.V.E.S, a warm, responsive voice assistant.';

        try {
          const connectedSession = await liveAi.live.connect({
            model,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
              systemInstruction,
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: LIVE_TOOLS,
            },
            callbacks: {
              onmessage: (serverMessage: LiveServerMessage) => {
                if (closed) return;
                safeSendJson(clientWs, serverMessage);
              },
              onerror: (err: ErrorEvent) => {
                if (closed) return;
                const errText = err?.message || 'Gemini Live connection error';
                safeSendJson(clientWs, {
                  error: {
                    code: /429|quota|resource_exhausted|rate/i.test(errText) ? 429 : 500,
                    message: errText,
                  },
                });
              },
              onclose: (event: CloseEvent) => {
                if (closed) return;
                const code = event?.code && event.code >= 1000 && event.code <= 4999 ? event.code : 1000;
                const reason = (event?.reason || '').slice(0, 120);
                closed = true;
                session = null;
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.close(code, reason);
                }
              },
            },
          });

          if (closed) {
            try {
              connectedSession.close();
            } catch {
              // ignore
            }
            return;
          }

          session = connectedSession;
          connecting = false;
          safeSendJson(clientWs, { setupComplete: {} });
        } catch (err) {
          connecting = false;
          const errMsg = err instanceof Error ? err.message : 'Failed to open Gemini Live session.';
          const isQuota = /429|quota|resource_exhausted|rate/i.test(errMsg);
          safeSendJson(clientWs, {
            error: {
              code: isQuota ? 429 : 500,
              message: errMsg,
            },
          });
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1011, errMsg.slice(0, 120));
          }
        }
        return;
      }

      if (!session) {
        return;
      }

      try {
        if (message.realtimeInput?.audio?.data) {
          const mimeType =
            typeof message.realtimeInput.audio.mimeType === 'string'
              ? message.realtimeInput.audio.mimeType
              : 'audio/pcm;rate=16000';
          session.sendRealtimeInput({
            audio: {
              data: String(message.realtimeInput.audio.data),
              mimeType,
            },
          });
          return;
        }

        if (message.realtimeInput?.video?.data) {
          const mimeType =
            typeof message.realtimeInput.video.mimeType === 'string'
              ? message.realtimeInput.video.mimeType
              : 'image/jpeg';
          session.sendRealtimeInput({
            video: {
              data: String(message.realtimeInput.video.data),
              mimeType,
            },
          });
          return;
        }

        if (message.clientContent && Array.isArray(message.clientContent.turns)) {
          session.sendClientContent({
            turns: message.clientContent.turns,
            turnComplete: Boolean(message.clientContent.turnComplete),
          });
          return;
        }

        if (Array.isArray(message.toolResponse?.functionResponses)) {
          session.sendToolResponse({
            functionResponses: message.toolResponse.functionResponses,
          });
          return;
        }

        if (typeof message.contextUpdate?.systemInstruction === 'string') {
          session.sendContextUpdate({
            systemInstruction: message.contextUpdate.systemInstruction.slice(0, 16000),
          });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Live stream forwarding error.';
        safeSendJson(clientWs, {
          error: {
            code: 500,
            message: errMsg,
          },
        });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`J.A.R.V.E.S server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start J.A.R.V.E.S server:', err);
  process.exit(1);
});
