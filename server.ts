import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const distPath = path.resolve(__dirname, 'dist');
const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && hasBuiltDist);

interface AnimateVideoRequestBody {
  imageBase64?: string;
  mimeType?: string;
  prompt?: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/animate-video', async (req, res) => {
    const body = (req.body || {}) as AnimateVideoRequestBody;
    const {
      imageBase64,
      mimeType = 'image/png',
      prompt,
      aspectRatio = '16:9',
      duration = '5s',
    } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({
        error: 'Please upload an image before generating a video.',
      });
      return;
    }

    if (aspectRatio !== '16:9' && aspectRatio !== '9:16') {
      res.status(400).json({
        error: 'Aspect ratio must be either 16:9 (landscape) or 9:16 (portrait).',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'A billing-enabled GEMINI_API_KEY is required for gemini-omni-1.2-flash video generation. Configure it in AI Studio Settings > Secrets and try again.',
      });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;
    const motionPrompt =
      (prompt && prompt.trim()) ||
      'Smoothly animate this physics laboratory visual with realistic motion, subtle glowing energy trails, and cinematic camera drift.';

    try {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: cleanBase64,
            },
            {
              type: 'text',
              text: motionPrompt,
            },
          ],
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio,
            duration: duration as '5s' | '8s' | '10s',
          },
        } as Parameters<typeof ai.interactions.create>[0],
        { timeout: 300000 },
      );

      const videoPart = interaction.output_video;
      if (videoPart?.data) {
        res.json({
          videoBase64: videoPart.data,
          mimeType: videoPart.mime_type || 'video/mp4',
          aspectRatio,
        });
        return;
      }

      if (videoPart?.uri) {
        res.json({
          videoUri: videoPart.uri,
          mimeType: videoPart.mime_type || 'video/mp4',
          aspectRatio,
        });
        return;
      }

      res.status(502).json({
        error:
          'The model completed without returning video data. Please try a different prompt or photo.',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Video generation failed.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      let userMessage = message;
      if (status === 403 || status === 400) {
        userMessage = `Gemini API rejected the request (${status}). Verify that a billing-enabled API key is configured in Settings > Secrets. Details: ${message}`;
      } else if (status === 429) {
        userMessage =
          'Quota exhausted (429). Video generation with gemini-omni-1.2-flash requires a paid API key in Settings > Secrets.';
      }
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: userMessage,
      });
    }
  });

  if (isProduction) {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhysicsLab 3D server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
