import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  InvestigationSubmissionSchema,
} from './shared/investigationSchema.ts';
import {
  runOrchestratedInvestigation,
  type OrchestratorStreamEvent,
} from './server/investigationOrchestrator.ts';

const PORT = 3000;

function validateUploadedEvidenceFiles(
  evidence: { label: string; type: string; fileMimeType?: string }[]
): string | null {
  for (const item of evidence) {
    if (item.type === 'file' && item.fileMimeType) {
      const isAllowed = (ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(
        item.fileMimeType
      );
      if (!isAllowed) {
        return `Unsupported file type "${item.fileMimeType}" on evidence "${item.label}".`;
      }
    }
  }
  return null;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/investigations/analyze', async (req: Request, res: Response) => {
    const parsed = InvestigationSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid investigation submission.',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const fileError = validateUploadedEvidenceFiles(parsed.data.evidence);
    if (fileError) {
      res.status(400).json({ error: fileError });
      return;
    }

    try {
      const record = await runOrchestratedInvestigation(parsed.data);
      res.json(record);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error during investigation.';
      const status =
        message.includes('GEMINI_API_KEY') || message.includes('PERMISSION_DENIED') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/investigations/stream', async (req: Request, res: Response) => {
    const parsed = InvestigationSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid investigation submission.',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const fileError = validateUploadedEvidenceFiles(parsed.data.evidence);
    if (fileError) {
      res.status(400).json({ error: fileError });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    const heartbeat = setInterval(() => {
      if (!closed && !res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 4000);

    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
      clearInterval(heartbeat);
    });

    const writeEvent = (event: OrchestratorStreamEvent) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await runOrchestratedInvestigation(parsed.data, writeEvent);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error during investigation.';
      writeEvent({ type: 'error', error: message });
    } finally {
      clearInterval(heartbeat);
      if (!closed) {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SCAMNEXUS AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SCAMNEXUS AI server:', err);
  process.exit(1);
});
