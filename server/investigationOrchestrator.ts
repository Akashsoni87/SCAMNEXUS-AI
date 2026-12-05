import { GoogleGenAI, ThinkingLevel, Type, type Part } from '@google/genai';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  AgentAssumptionSchema,
  AgentFactSchema,
  AgentFindingSchema,
  AttackReconstructionSchema,
  ModuleRiskLevelSchema,
  type AgentExecutionReport,
  type AttackReconstruction,
  type ConflictingConclusion,
  type EvidenceItem,
  type InvestigationAnalysis,
  type InvestigationRecord,
  type InvestigationSubmission,
  type SpecialistAgentId,
} from '../shared/investigationSchema.ts';
import { buildCorrelationGraph } from './correlationEngine.ts';
import {
  calculateExplainableRisk,
  deduplicateAgentFindings,
  detectConflictingConclusions,
} from './riskScoringEngine.ts';

const AGENT_TIMEOUT_MS = 28000;

export type OrchestratorStreamEvent =
  | {
      type: 'init';
      orchestrationId: string;
      executionDisclosure: string;
      agents: { agentId: SpecialistAgentId; agentName: string; assignedEvidenceIds: string[] }[];
    }
  | {
      type: 'stage';
      stageName: string;
      message: string;
    }
  | {
      type: 'agent_update';
      agentId: SpecialistAgentId;
      agentName: string;
      status: 'running' | 'completed' | 'skipped' | 'failed';
      assignedEvidenceIds: string[];
      durationMs?: number;
      findingsCount?: number;
      confidence?: 'Low' | 'Medium' | 'High';
      errorMessage?: string;
    }
  | {
      type: 'complete';
      record: InvestigationRecord;
    }
  | {
      type: 'error';
      error: string;
    };

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to run AI investigations.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function formatGeminiErrorMessage(rawMessage: string): string {
  try {
    const parsed = JSON.parse(rawMessage);
    const errObj = parsed?.error ?? parsed;
    if (errObj && typeof errObj.message === 'string') {
      const code = errObj.code ? ` (${errObj.code})` : '';
      const status = errObj.status ? ` [${errObj.status}]` : '';
      if (errObj.code === 429 || errObj.status === 'RESOURCE_EXHAUSTED') {
        return `Gemini API quota exhausted${code}. If using a free-tier key, check Settings > Secrets to use a billing-enabled API key or wait for quota reset.`;
      }
      if (errObj.code === 503 || errObj.status === 'UNAVAILABLE') {
        return `Gemini model temporarily unavailable under high demand${code}. Please retry shortly.`;
      }
      if (errObj.code === 403 || errObj.status === 'PERMISSION_DENIED' || errObj.status === 'API_KEY_INVALID') {
        return `Gemini API key rejected${code}${status}. Verify your key in Settings > Secrets.`;
      }
      return `${errObj.message.split('\n')[0]}${code}`;
    }
  } catch {
    // not JSON
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return 'Gemini API quota exhausted (429). Check Settings > Secrets to select a billing-enabled API key or retry after quota reset.';
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return 'Gemini API key invalid or unauthorized. Please verify your key in Settings > Secrets.';
  }
  return rawMessage;
}

async function generateValidatedJson<T>(
  ai: GoogleGenAI,
  agentLabel: string,
  systemInstruction: string,
  parts: Part[],
  responseSchema: Record<string, unknown>,
  zodValidator: z.ZodType<T>,
  thinkingLevel: ThinkingLevel = ThinkingLevel.LOW,
  onModelUsed?: (modelName: string) => void
): Promise<T> {
  let lastError: Error | null = null;
  const modelSequence = [PRIMARY_MODEL, FALLBACK_MODEL];

  for (const modelName of modelSequence) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);

      try {
        const apiPromise = ai.models.generateContent({
          model: modelName,
          contents: { parts },
          config: {
            abortSignal: controller.signal,
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig: { thinkingLevel },
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`${agentLabel} timed out after ${AGENT_TIMEOUT_MS / 1000}s`)),
            AGENT_TIMEOUT_MS + 500
          )
        );

        const response = await Promise.race([apiPromise, timeoutPromise]);
        clearTimeout(timer);

        const rawText = response.text?.trim();
        if (!rawText) {
          throw new Error('Model returned an empty JSON response.');
        }

        const parsed = JSON.parse(rawText);
        const validated = zodValidator.safeParse(parsed);
        if (!validated.success) {
          throw new Error(
            `Schema validation error: ${validated.error.issues
              .map((i) => `${i.path.join('.')}: ${i.message}`)
              .slice(0, 3)
              .join('; ')}`
          );
        }
        onModelUsed?.(modelName);
        return validated.data;
      } catch (err: unknown) {
        clearTimeout(timer);
        const rawMsg = err instanceof Error ? err.message : 'Unknown model error';
        lastError = new Error(formatGeminiErrorMessage(rawMsg));
        console.error(
          `[SCAMNEXUS Orchestrator] ${agentLabel} (${modelName}) attempt ${attempt + 1} error:`,
          rawMsg
        );
        if (
          rawMsg.includes('API_KEY_INVALID') ||
          rawMsg.includes('PERMISSION_DENIED') ||
          rawMsg.includes('GEMINI_API_KEY')
        ) {
          throw lastError;
        }
        if (
          rawMsg.includes('RESOURCE_EXHAUSTED') ||
          rawMsg.includes('429') ||
          rawMsg.includes('503') ||
          rawMsg.includes('UNAVAILABLE') ||
          rawMsg.includes('NOT_FOUND')
        ) {
          // Do not burn extra quota retrying the same exhausted/unavailable model; move to fallback
          break;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }
  }

  throw lastError ?? new Error(`${agentLabel} failed after fallback.`);
}

function formatEvidenceItemText(item: EvidenceItem): string {
  const lines: string[] = [
    `--- EVIDENCE [ID: ${item.id}] | Type: ${item.type} | Label: ${item.label} ---`,
  ];
  if (item.type === 'sms_whatsapp') {
    if (item.channel) lines.push(`Channel: ${item.channel}`);
    if (item.senderPhoneOrHandle) lines.push(`Sender: ${item.senderPhoneOrHandle}`);
    if (item.recipientPhoneOrHandle) lines.push(`Recipient: ${item.recipientPhoneOrHandle}`);
    if (item.messageTimestamp) lines.push(`Timestamp: ${item.messageTimestamp}`);
    if (item.messageText) lines.push(`Message Text:\n${item.messageText}`);
  } else if (item.type === 'url') {
    if (item.url) lines.push(`URL: ${item.url}`);
    if (item.urlContext) lines.push(`Context: ${item.urlContext}`);
  } else if (item.type === 'email') {
    if (item.emailFrom) lines.push(`From: ${item.emailFrom}`);
    if (item.emailReplyTo) lines.push(`Reply-To: ${item.emailReplyTo}`);
    if (item.emailTo) lines.push(`To: ${item.emailTo}`);
    if (item.emailSubject) lines.push(`Subject: ${item.emailSubject}`);
    if (item.emailBody) lines.push(`Body:\n${item.emailBody}`);
  } else if (item.type === 'call_transcript') {
    if (item.callerNumber) lines.push(`Caller Number: ${item.callerNumber}`);
    if (item.claimedIdentity) lines.push(`Claimed Identity: ${item.claimedIdentity}`);
    if (item.callDuration) lines.push(`Duration: ${item.callDuration}`);
    if (item.transcriptText) lines.push(`Transcript:\n${item.transcriptText}`);
  } else if (item.type === 'payment_request') {
    if (item.paymentAmount) lines.push(`Amount: ${item.paymentCurrency || ''} ${item.paymentAmount}`);
    if (item.paymentMethod) lines.push(`Method/Rail: ${item.paymentMethod}`);
    if (item.payeeIdentifier) lines.push(`Payee Identifier: ${item.payeeIdentifier}`);
    if (item.beneficiaryName) lines.push(`Beneficiary Name: ${item.beneficiaryName}`);
    if (typeof item.otpRequested === 'boolean') {
      lines.push(`OTP/PIN Requested: ${item.otpRequested ? 'YES' : 'NO'}`);
    }
    if (item.paymentNotes) lines.push(`Notes: ${item.paymentNotes}`);
  } else if (item.type === 'file') {
    if (item.fileName) lines.push(`File Name: ${item.fileName}`);
    if (item.fileMimeType) lines.push(`MIME: ${item.fileMimeType}`);
    if (item.fileNotes) lines.push(`Investigator Notes: ${item.fileNotes}`);
    if (item.fileTextPreview) lines.push(`Text Content:\n${item.fileTextPreview}`);
  }
  return lines.join('\n');
}

function buildMultimodalParts(headerText: string, items: EvidenceItem[]): Part[] {
  const parts: Part[] = [
    {
      text: [headerText, ...items.map(formatEvidenceItemText)].join('\n\n'),
    },
  ];
  for (const item of items) {
    if (
      item.type === 'file' &&
      item.fileBase64 &&
      item.fileMimeType &&
      (item.fileMimeType.startsWith('image/') || item.fileMimeType === 'application/pdf')
    ) {
      parts.push({
        text: `Visual/Document artifact for Evidence ID [${item.id}] (${item.fileName || 'file'}):`,
      });
      parts.push({
        inlineData: {
          mimeType: item.fileMimeType,
          data: item.fileBase64,
        },
      });
    }
  }
  return parts;
}

function containsUrlHint(item: EvidenceItem): boolean {
  const text = [
    item.url,
    item.urlContext,
    item.messageText,
    item.emailBody,
    item.transcriptText,
    item.paymentNotes,
    item.fileTextPreview,
    item.fileNotes,
  ]
    .filter(Boolean)
    .join(' ');
  return /https?:\/\/|www\.|\.[a-z]{2,}\//i.test(text);
}

const BASE_AGENT_SCHEMA_PROPS = {
  summary: { type: Type.STRING },
  confidence: { type: Type.STRING, enum: ['Low', 'Medium', 'High'] },
  confidenceRationale: { type: Type.STRING },
  observedFacts: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        statement: { type: Type.STRING },
        evidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['statement', 'evidenceIds'],
    },
  },
  inferredAssumptions: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        statement: { type: Type.STRING },
        basis: { type: Type.STRING },
        uncertainty: { type: Type.STRING },
      },
      required: ['statement', 'basis', 'uncertainty'],
    },
  },
  findings: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        severity: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
        evidenceReferences: { type: Type.ARRAY, items: { type: Type.STRING } },
        classification: {
          type: Type.STRING,
          enum: ['observed_fact', 'inferred_hypothesis'],
        },
      },
      required: [
        'id',
        'title',
        'description',
        'severity',
        'evidenceReferences',
        'classification',
      ],
    },
  },
  suspiciousIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
  recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
  limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
  missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
};

const BaseAgentZod = z.object({
  summary: z.string(),
  confidence: z.enum(['Low', 'Medium', 'High']),
  confidenceRationale: z.string(),
  observedFacts: z.array(AgentFactSchema),
  inferredAssumptions: z.array(AgentAssumptionSchema),
  findings: z.array(AgentFindingSchema),
  suspiciousIndicators: z.array(z.string()),
  recommendations: z.array(z.string()),
  limitations: z.array(z.string()),
  missingInformation: z.array(z.string()),
});

const MessageAgentZod = BaseAgentZod.extend({
  urgencyIndicators: z.array(
    z.object({
      phrase: z.string(),
      tactic: z.string(),
      severity: z.enum(['low', 'medium', 'high']),
    })
  ),
  manipulationTactics: z.array(z.string()),
  impersonationCues: z.array(z.string()),
  suspiciousLanguageFlags: z.array(z.string()),
  moduleRiskLevel: ModuleRiskLevelSchema,
});

const UrlAgentZod = BaseAgentZod.extend({
  verificationNotice: z.string(),
  analyzedUrls: z.array(
    z.object({
      url: z.string(),
      extractedDomain: z.string(),
      structuralRisk: ModuleRiskLevelSchema,
      indicators: z.array(z.string()),
      looksLikeTyposquattingOf: z.string(),
    })
  ),
  moduleRiskLevel: ModuleRiskLevelSchema,
});

const IdentityAgentZod = BaseAgentZod.extend({
  claimedOrganizations: z.array(z.string()),
  claimedPersonas: z.array(z.string()),
  inconsistencies: z.array(
    z.object({
      description: z.string(),
      conflictingEvidenceIds: z.array(z.string()),
      severity: z.enum(['low', 'medium', 'high']),
    })
  ),
  moduleRiskLevel: ModuleRiskLevelSchema,
});

const FinancialAgentZod = BaseAgentZod.extend({
  paymentDemands: z.array(
    z.object({
      amountOrRange: z.string(),
      railOrMethod: z.string(),
      targetAccountOrHandle: z.string(),
      riskReason: z.string(),
    })
  ),
  otpOrCredentialHarvesting: z.boolean(),
  otpHarvestingDetails: z.string(),
  suspiciousAccountDetails: z.array(z.string()),
  moduleRiskLevel: ModuleRiskLevelSchema,
});

const CorrelationAgentZod = BaseAgentZod.extend({
  primaryFraudTypology: z.string(),
  executiveSummary: z.string(),
  attackFlowNarrative: z.string(),
  crossEvidenceLinks: z.array(
    z.object({
      sourceEvidenceId: z.string(),
      targetEvidenceId: z.string(),
      connectionType: z.string(),
      explanation: z.string(),
    })
  ),
  corroboratedSignals: z.array(z.string()),
  detectedConflicts: z.array(
    z.object({
      topic: z.string(),
      agentA: z.string(),
      positionA: z.string(),
      agentB: z.string(),
      positionB: z.string(),
      resolutionNote: z.string(),
    })
  ),
  attackReconstruction: AttackReconstructionSchema,
  extractedEntities: z.object({
    phoneNumbers: z.array(
      z.object({
        value: z.string(),
        role: z.string(),
        sourceEvidenceIds: z.array(z.string()),
      })
    ),
    urlsAndDomains: z.array(
      z.object({
        url: z.string(),
        domain: z.string(),
        sourceEvidenceIds: z.array(z.string()),
      })
    ),
    claimedOrganizations: z.array(
      z.object({
        name: z.string(),
        impersonated: z.boolean(),
        sourceEvidenceIds: z.array(z.string()),
      })
    ),
    paymentDetails: z.array(
      z.object({
        identifier: z.string(),
        rail: z.string(),
        beneficiary: z.string(),
        sourceEvidenceIds: z.array(z.string()),
      })
    ),
    emailAddresses: z.array(
      z.object({
        address: z.string(),
        role: z.string(),
        sourceEvidenceIds: z.array(z.string()),
      })
    ),
  }),
  moduleRiskLevel: ModuleRiskLevelSchema,
});

const RiskAssessmentAgentZod = BaseAgentZod.extend({
  scoreNarrative: z.string(),
  keyUncertaintyNotes: z.array(z.string()),
});

const ProtectionAgentZod = BaseAgentZod.extend({
  immediateActions: z.array(
    z.object({
      priority: z.enum(['Immediate', 'High', 'Recommended']),
      title: z.string(),
      steps: z.string(),
      rationale: z.string(),
    })
  ),
  reportingChannels: z.array(z.string()),
  evidencePreservationTips: z.array(z.string()),
});

const STRICT_GROUNDING_RULES = `STRICT RELIABILITY RULES:
- Cite ONLY exact Evidence IDs present in the prompt (e.g., ev_1). Never invent Evidence IDs.
- Keep responses concise, structured, and factual.
- Separate directly observed facts (observedFacts, classification: "observed_fact") from inferred hypotheses (inferredAssumptions, classification: "inferred_hypothesis").
- NEVER fabricate facts, phone owners, bank registrations, or live website statuses.
- NEVER claim a URL, phone number, bank account, or identity is independently verified unless an authoritative verification source was explicitly provided in the evidence.`;

function formatExecutionDisclosure(models: Set<string>): string {
  const modelList = models.size > 0 ? Array.from(models).join(' + ') : PRIMARY_MODEL;
  return `Orchestrated across 7 dedicated specialist prompts using Gemini (${modelList}) in 3 concurrent execution stages, paired with deterministic entity correlation and mathematical threat scoring.`;
}

export async function runOrchestratedInvestigation(
  submission: InvestigationSubmission,
  emit?: (event: OrchestratorStreamEvent) => void
): Promise<InvestigationRecord> {
  const ai = getGeminiClient();
  const orchestrationId = randomUUID();
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const validEvidenceIds = new Set(submission.evidence.map((e) => e.id));
  const usedModels = new Set<string>();
  const trackModel = (modelName: string) => usedModels.add(modelName);

  const messageEvidence = submission.evidence.filter((e) =>
    ['sms_whatsapp', 'email', 'call_transcript', 'file'].includes(e.type)
  );
  const urlEvidence = submission.evidence.filter(
    (e) => e.type === 'url' || e.type === 'file' || containsUrlHint(e)
  );
  const identityEvidence = submission.evidence.filter((e) =>
    ['sms_whatsapp', 'email', 'call_transcript', 'payment_request', 'file'].includes(e.type)
  );
  const financialEvidence = submission.evidence.filter((e) =>
    ['payment_request', 'sms_whatsapp', 'email', 'call_transcript', 'file'].includes(e.type)
  );
  const allEvidenceIds = submission.evidence.map((e) => e.id);

  emit?.({
    type: 'init',
    orchestrationId,
    executionDisclosure: formatExecutionDisclosure(new Set([PRIMARY_MODEL])),
    agents: [
      {
        agentId: 'message_analysis',
        agentName: 'Message Intelligence Agent',
        assignedEvidenceIds: messageEvidence.map((e) => e.id),
      },
      {
        agentId: 'url_analysis',
        agentName: 'URL Intelligence Agent',
        assignedEvidenceIds: urlEvidence.map((e) => e.id),
      },
      {
        agentId: 'identity_verification',
        agentName: 'Identity Intelligence Agent',
        assignedEvidenceIds: identityEvidence.map((e) => e.id),
      },
      {
        agentId: 'financial_analysis',
        agentName: 'Financial Threat Intelligence Agent',
        assignedEvidenceIds: financialEvidence.map((e) => e.id),
      },
      {
        agentId: 'evidence_correlation',
        agentName: 'Evidence Correlation Agent',
        assignedEvidenceIds: allEvidenceIds,
      },
      {
        agentId: 'risk_assessment',
        agentName: 'Explainable Risk Intelligence Agent',
        assignedEvidenceIds: allEvidenceIds,
      },
      {
        agentId: 'protection_recommendation',
        agentName: 'Protection Advisor Agent',
        assignedEvidenceIds: allEvidenceIds,
      },
    ],
  });

  const concurrencyStages: {
    stageName: string;
    agents: SpecialistAgentId[];
    durationMs: number;
  }[] = [];

  // =========================================================================
  // STAGE 1: Concurrent Specialist Prompts (Agents 1–4)
  // =========================================================================
  emit?.({
    type: 'stage',
    stageName: 'Stage 1: Concurrent Specialist Analysis',
    message:
      'Dispatching relevant evidence concurrently to Message, URL, Identity, and Financial Intelligence agents.',
  });

  const stage1Start = Date.now();

  const runMessageAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof MessageAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'message_analysis';
    const agentName = 'Message Intelligence Agent';
    const assignedIds = messageEvidence.map((e) => e.id);
    if (messageEvidence.length === 0) {
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'skipped',
        assignedEvidenceIds: [],
        durationMs: 0,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'skipped',
          assignedEvidenceIds: [],
          durationMs: 0,
          summary: 'No messaging, email, transcript, or document artifacts were supplied.',
          confidence: 'Low',
          confidenceRationale: 'No relevant text artifacts assigned.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: ['Collect original SMS, WhatsApp, or email body if available.'],
          limitations: ['Skipped due to absence of message or transcript artifacts.'],
          missingInformation: ['SMS, WhatsApp, email, or call transcript text'],
        },
        data: null,
      };
    }

    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: assignedIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          urgencyIndicators: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phrase: { type: Type.STRING },
                tactic: { type: Type.STRING },
                severity: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
              },
              required: ['phrase', 'tactic', 'severity'],
            },
          },
          manipulationTactics: { type: Type.ARRAY, items: { type: Type.STRING } },
          impersonationCues: { type: Type.ARRAY, items: { type: Type.STRING } },
          suspiciousLanguageFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
          moduleRiskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'urgencyIndicators',
          'manipulationTactics',
          'impersonationCues',
          'suspiciousLanguageFlags',
          'moduleRiskLevel',
        ],
      };

      const parts = buildMultimodalParts(
        `Case: ${submission.caseTitle}\nNotes: ${submission.caseNotes || 'None'}\nAnalyze urgency, coercion, social engineering tactics, and impersonation cues.`,
        messageEvidence
      );

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the Message Intelligence Agent in SCAMNEXUS AI.\n${STRICT_GROUNDING_RULES}`,
        parts,
        schema,
        MessageAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        findingsCount: data.findings.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Message agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          summary: `Agent execution failed: ${msg}`,
          confidence: 'Low',
          confidenceRationale: 'Model request failed before producing validated output.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Message analysis could not complete due to API error or timeout.'],
          missingInformation: [],
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const runUrlAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof UrlAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'url_analysis';
    const agentName = 'URL Intelligence Agent';
    const assignedIds = urlEvidence.map((e) => e.id);

    if (urlEvidence.length === 0) {
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'skipped',
        assignedEvidenceIds: [],
        durationMs: 0,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'skipped',
          assignedEvidenceIds: [],
          durationMs: 0,
          summary: 'No URLs or link-bearing artifacts were identified in the submission.',
          confidence: 'Low',
          confidenceRationale: 'No URL indicators present.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: ['Submit any links embedded in messages or screenshots if available.'],
          limitations: [
            'Static URL analysis skipped: no URLs supplied.',
            'No live website verification, DNS lookup, or WHOIS query was performed.',
          ],
          missingInformation: ['Suspicious URLs or landing page links if applicable'],
        },
        data: null,
      };
    }

    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: assignedIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          verificationNotice: { type: Type.STRING },
          analyzedUrls: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                url: { type: Type.STRING },
                extractedDomain: { type: Type.STRING },
                structuralRisk: {
                  type: Type.STRING,
                  enum: ['Low', 'Medium', 'High', 'Critical'],
                },
                indicators: { type: Type.ARRAY, items: { type: Type.STRING } },
                looksLikeTyposquattingOf: { type: Type.STRING },
              },
              required: [
                'url',
                'extractedDomain',
                'structuralRisk',
                'indicators',
                'looksLikeTyposquattingOf',
              ],
            },
          },
          moduleRiskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'verificationNotice',
          'analyzedUrls',
          'moduleRiskLevel',
        ],
      };

      const parts = buildMultimodalParts(
        `Case: ${submission.caseTitle}\nExamine ONLY static URL structure, domains, TLDs, typosquatting, obfuscation, and phishing path patterns.`,
        urlEvidence
      );

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the URL Intelligence Agent in SCAMNEXUS AI.
CRITICAL URL RULE: You have NO live internet, DNS, WHOIS, or sandbox browser access. Perform ONLY static structural inspection of URLs/domains visible in the evidence. Explicitly state in verificationNotice and limitations that live website verification was NOT performed.\n${STRICT_GROUNDING_RULES}`,
        parts,
        schema,
        UrlAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        findingsCount: data.findings.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'URL agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          summary: `Agent execution failed: ${msg}`,
          confidence: 'Low',
          confidenceRationale: 'Model request failed.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Static URL analysis did not complete due to API error or timeout.'],
          missingInformation: [],
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const runIdentityAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof IdentityAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'identity_verification';
    const agentName = 'Identity Intelligence Agent';
    const assignedIds = identityEvidence.map((e) => e.id);

    if (identityEvidence.length === 0) {
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'skipped',
        assignedEvidenceIds: [],
        durationMs: 0,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'skipped',
          assignedEvidenceIds: [],
          durationMs: 0,
          summary: 'No identity-bearing artifacts were submitted.',
          confidence: 'Low',
          confidenceRationale: 'No relevant artifacts.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: ['Collect sender email headers, phone numbers, or claimed organization names.'],
          limitations: ['Skipped due to lack of sender, caller, or organization evidence.'],
          missingInformation: ['Sender addresses, caller IDs, or claimed organization names'],
        },
        data: null,
      };
    }

    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: assignedIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          claimedOrganizations: { type: Type.ARRAY, items: { type: Type.STRING } },
          claimedPersonas: { type: Type.ARRAY, items: { type: Type.STRING } },
          inconsistencies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                conflictingEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                severity: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
              },
              required: ['description', 'conflictingEvidenceIds', 'severity'],
            },
          },
          moduleRiskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'claimedOrganizations',
          'claimedPersonas',
          'inconsistencies',
          'moduleRiskLevel',
        ],
      };

      const parts = buildMultimodalParts(
        `Case: ${submission.caseTitle}\nIdentify claimed organizations, personas, sender/reply-to/domain mismatches, and cross-artifact identity inconsistencies.`,
        identityEvidence
      );

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the Identity Intelligence Agent in SCAMNEXUS AI.
CRITICAL IDENTITY RULE: Never claim a phone number, caller ID, email sender, or person is authentically verified unless an official cryptographic/registry verification proof was explicitly supplied. Highlight inconsistencies between claimed identities and technical identifiers.\n${STRICT_GROUNDING_RULES}`,
        parts,
        schema,
        IdentityAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        findingsCount: data.findings.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Identity agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          summary: `Agent execution failed: ${msg}`,
          confidence: 'Low',
          confidenceRationale: 'Model request failed.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Identity intelligence analysis did not complete.'],
          missingInformation: [],
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const runFinancialAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof FinancialAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'financial_analysis';
    const agentName = 'Financial Threat Intelligence Agent';
    const assignedIds = financialEvidence.map((e) => e.id);

    if (financialEvidence.length === 0) {
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'skipped',
        assignedEvidenceIds: [],
        durationMs: 0,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'skipped',
          assignedEvidenceIds: [],
          durationMs: 0,
          summary: 'No payment or financial artifacts were submitted.',
          confidence: 'Low',
          confidenceRationale: 'No financial artifacts.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: ['Submit any requested account IDs, UPI handles, or wire instructions.'],
          limitations: ['Skipped due to absence of financial demand evidence.'],
          missingInformation: ['Payment handles, account details, or invoice requests'],
        },
        data: null,
      };
    }

    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: assignedIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          paymentDemands: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                amountOrRange: { type: Type.STRING },
                railOrMethod: { type: Type.STRING },
                targetAccountOrHandle: { type: Type.STRING },
                riskReason: { type: Type.STRING },
              },
              required: ['amountOrRange', 'railOrMethod', 'targetAccountOrHandle', 'riskReason'],
            },
          },
          otpOrCredentialHarvesting: { type: Type.BOOLEAN },
          otpHarvestingDetails: { type: Type.STRING },
          suspiciousAccountDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
          moduleRiskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'paymentDemands',
          'otpOrCredentialHarvesting',
          'otpHarvestingDetails',
          'suspiciousAccountDetails',
          'moduleRiskLevel',
        ],
      };

      const parts = buildMultimodalParts(
        `Case: ${submission.caseTitle}\nInspect payment demands, irreversible rails (UPI, wire, crypto, gift cards), beneficiary mismatches, and OTP/PIN/CVV harvesting indicators.`,
        financialEvidence
      );

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the Financial Threat Intelligence Agent in SCAMNEXUS AI.
CRITICAL FINANCIAL RULE: Never claim a bank account, routing number, IBAN, or UPI handle was verified against an external banking registry. Analyze only the structural and contextual risk signals present in the evidence.\n${STRICT_GROUNDING_RULES}`,
        parts,
        schema,
        FinancialAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        findingsCount: data.findings.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Financial agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: assignedIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: assignedIds,
          durationMs,
          summary: `Agent execution failed: ${msg}`,
          confidence: 'Low',
          confidenceRationale: 'Model request failed.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Financial threat analysis did not complete.'],
          missingInformation: [],
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const [msgRes, urlRes, idRes, finRes] = await Promise.all([
    runMessageAgent(),
    runUrlAgent(),
    runIdentityAgent(),
    runFinancialAgent(),
  ]);

  concurrencyStages.push({
    stageName: 'Stage 1: Concurrent Specialist Analysis',
    agents: ['message_analysis', 'url_analysis', 'identity_verification', 'financial_analysis'],
    durationMs: Date.now() - stage1Start,
  });

  const stage1Reports = [msgRes.report, urlRes.report, idRes.report, finRes.report];
  const anySucceeded = stage1Reports.some((r) => r.status === 'completed');
  const firstFatal = stage1Reports.find((r) => r.status === 'failed')?.errorMessage;
  if (!anySucceeded && firstFatal) {
    throw new Error(firstFatal);
  }

  // =========================================================================
  // STAGE 2: Evidence Correlation Agent + Attack Reconstruction
  // =========================================================================
  emit?.({
    type: 'stage',
    stageName: 'Stage 2: Threat Correlation & Attack Reconstruction',
    message:
      'Connecting entities, mapping cross-evidence relationships, flagging contradictions, and reconstructing the scam pattern.',
  });
  const stage2Start = Date.now();
  const corrAgentId: SpecialistAgentId = 'evidence_correlation';
  const corrAgentName = 'Evidence Correlation Agent';

  emit?.({
    type: 'agent_update',
    agentId: corrAgentId,
    agentName: corrAgentName,
    status: 'running',
    assignedEvidenceIds: allEvidenceIds,
  });

  const stage1Digest = stage1Reports.map((r) => ({
    agentName: r.agentName,
    status: r.status,
    summary: r.summary,
    observedFacts: r.observedFacts,
    inferredAssumptions: r.inferredAssumptions,
    findings: r.findings,
  }));

  let corrData: z.infer<typeof CorrelationAgentZod> | null = null;
  let corrReport: AgentExecutionReport;

  try {
    const corrSchema = {
      type: Type.OBJECT,
      properties: {
        ...BASE_AGENT_SCHEMA_PROPS,
        primaryFraudTypology: { type: Type.STRING },
        executiveSummary: { type: Type.STRING },
        attackFlowNarrative: { type: Type.STRING },
        crossEvidenceLinks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              sourceEvidenceId: { type: Type.STRING },
              targetEvidenceId: { type: Type.STRING },
              connectionType: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['sourceEvidenceId', 'targetEvidenceId', 'connectionType', 'explanation'],
          },
        },
        corroboratedSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
        detectedConflicts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              agentA: { type: Type.STRING },
              positionA: { type: Type.STRING },
              agentB: { type: Type.STRING },
              positionB: { type: Type.STRING },
              resolutionNote: { type: Type.STRING },
            },
            required: ['topic', 'agentA', 'positionA', 'agentB', 'positionB', 'resolutionNote'],
          },
        },
        attackReconstruction: {
          type: Type.OBJECT,
          properties: {
            scamPatternName: { type: Type.STRING },
            overallNarrative: { type: Type.STRING },
            stages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stageNumber: { type: Type.INTEGER },
                  stageTitle: { type: Type.STRING },
                  classification: { type: Type.STRING, enum: ['Observed', 'AI-inferred'] },
                  description: { type: Type.STRING },
                  supportingEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  attackerTactic: { type: Type.STRING },
                  disruptionPoint: { type: Type.STRING },
                },
                required: [
                  'stageNumber',
                  'stageTitle',
                  'classification',
                  'description',
                  'supportingEvidenceIds',
                  'attackerTactic',
                  'disruptionPoint',
                ],
              },
            },
            preventiveLessons: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['scamPatternName', 'overallNarrative', 'stages', 'preventiveLessons'],
        },
        extractedEntities: {
          type: Type.OBJECT,
          properties: {
            phoneNumbers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  role: { type: Type.STRING },
                  sourceEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['value', 'role', 'sourceEvidenceIds'],
              },
            },
            urlsAndDomains: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  url: { type: Type.STRING },
                  domain: { type: Type.STRING },
                  sourceEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['url', 'domain', 'sourceEvidenceIds'],
              },
            },
            claimedOrganizations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  impersonated: { type: Type.BOOLEAN },
                  sourceEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['name', 'impersonated', 'sourceEvidenceIds'],
              },
            },
            paymentDetails: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  identifier: { type: Type.STRING },
                  rail: { type: Type.STRING },
                  beneficiary: { type: Type.STRING },
                  sourceEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['identifier', 'rail', 'beneficiary', 'sourceEvidenceIds'],
              },
            },
            emailAddresses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  address: { type: Type.STRING },
                  role: { type: Type.STRING },
                  sourceEvidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['address', 'role', 'sourceEvidenceIds'],
              },
            },
          },
          required: [
            'phoneNumbers',
            'urlsAndDomains',
            'claimedOrganizations',
            'paymentDetails',
            'emailAddresses',
          ],
        },
        moduleRiskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
      },
      required: [
        ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
        'primaryFraudTypology',
        'executiveSummary',
        'attackFlowNarrative',
        'crossEvidenceLinks',
        'corroboratedSignals',
        'detectedConflicts',
        'attackReconstruction',
        'extractedEntities',
        'moduleRiskLevel',
      ],
    };

    const parts = buildMultimodalParts(
      `Case: ${submission.caseTitle}
Notes: ${submission.caseNotes || 'None'}

Stage 1 Specialist Outputs:
${JSON.stringify(stage1Digest, null, 2)}

Correlate entities across ALL submitted evidence items, explain which evidence supports each connection, identify any contradictory findings across agents, and reconstruct the step-by-step scam pattern (labeling Observed stages vs AI-inferred stages).`,
      submission.evidence
    );

    corrData = await generateValidatedJson(
      ai,
      corrAgentName,
      `You are the Evidence Correlation Agent in SCAMNEXUS AI.\n${STRICT_GROUNDING_RULES}`,
      parts,
      corrSchema,
      CorrelationAgentZod,
      ThinkingLevel.LOW,
      trackModel
    );

    const durationMs = Date.now() - stage2Start;
    emit?.({
      type: 'agent_update',
      agentId: corrAgentId,
      agentName: corrAgentName,
      status: 'completed',
      assignedEvidenceIds: allEvidenceIds,
      durationMs,
      findingsCount: corrData.findings.length,
      confidence: corrData.confidence,
    });

    corrReport = {
      agentId: corrAgentId,
      agentName: corrAgentName,
      status: 'completed',
      assignedEvidenceIds: allEvidenceIds,
      durationMs,
      summary: corrData.summary,
      confidence: corrData.confidence,
      confidenceRationale: corrData.confidenceRationale,
      observedFacts: corrData.observedFacts,
      inferredAssumptions: corrData.inferredAssumptions,
      findings: corrData.findings,
      suspiciousIndicators: corrData.suspiciousIndicators,
      recommendations: corrData.recommendations,
      limitations: corrData.limitations,
      missingInformation: corrData.missingInformation,
    };
  } catch (err: unknown) {
    const durationMs = Date.now() - stage2Start;
    const msg = err instanceof Error ? err.message : 'Correlation agent error';
    emit?.({
      type: 'agent_update',
      agentId: corrAgentId,
      agentName: corrAgentName,
      status: 'failed',
      assignedEvidenceIds: allEvidenceIds,
      durationMs,
      errorMessage: msg,
    });
    corrReport = {
      agentId: corrAgentId,
      agentName: corrAgentName,
      status: 'failed',
      assignedEvidenceIds: allEvidenceIds,
      durationMs,
      summary: `Correlation agent failed: ${msg}`,
      confidence: 'Low',
      confidenceRationale: 'Model request failed.',
      observedFacts: [],
      inferredAssumptions: [],
      findings: [],
      suspiciousIndicators: [],
      recommendations: [],
      limitations: ['Cross-evidence synthesis fell back to deterministic entity graph only.'],
      missingInformation: [],
      errorMessage: msg,
    };
  }

  concurrencyStages.push({
    stageName: 'Stage 2: Threat Correlation & Attack Reconstruction',
    agents: ['evidence_correlation'],
    durationMs: Date.now() - stage2Start,
  });

  // =========================================================================
  // STAGE 3: Deterministic Risk Engine + Concurrent Agents 6 & 7
  // =========================================================================
  emit?.({
    type: 'stage',
    stageName: 'Stage 3: Explainable Threat Scoring & Protection Advisory',
    message:
      'Computing deterministic Composite Threat Index, deduplicating indicators, and running Risk & Protection Advisor agents.',
  });
  const stage3Start = Date.now();

  const preScoringReports = [...stage1Reports, corrReport];
  const dedupResult = deduplicateAgentFindings(preScoringReports, validEvidenceIds);
  const conflicts: ConflictingConclusion[] = detectConflictingConclusions(
    preScoringReports,
    corrData?.detectedConflicts ?? []
  );

  const explainableRisk = calculateExplainableRisk(
    dedupResult.items,
    preScoringReports,
    conflicts,
    submission.evidence.length
  );

  const runRiskAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof RiskAssessmentAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'risk_assessment';
    const agentName = 'Explainable Risk Intelligence Agent';
    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: allEvidenceIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          scoreNarrative: { type: Type.STRING },
          keyUncertaintyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'scoreNarrative',
          'keyUncertaintyNotes',
        ],
      };

      const promptText = `Case: ${submission.caseTitle}
Deterministic Composite Threat Index: ${explainableRisk.overallScore}/100 (${explainableRisk.riskCategoryLabel || explainableRisk.severity})
IMPORTANT: This score is a deterministic Composite Threat Index—never refer to it as a "probability of fraud".
Uncertainty Margin: ±${explainableRisk.uncertaintyMargin} points (${explainableRisk.confidence} confidence)
Formula: ${explainableRisk.formulaDescription}

Deduplicated Threat Indicators:
${JSON.stringify(explainableRisk.indicators, null, 2)}

Conflicts Detected:
${JSON.stringify(conflicts, null, 2)}

Provide an objective detailed explanation of this calculated Composite Threat Index, highlighting uncertainty, missing evidence, and observed facts vs assumptions.`;

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the Explainable Risk Intelligence Agent in SCAMNEXUS AI.\n${STRICT_GROUNDING_RULES}`,
        [{ text: promptText }],
        schema,
        RiskAssessmentAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: allEvidenceIds,
        durationMs,
        findingsCount: data.findings.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: allEvidenceIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Risk assessment agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: allEvidenceIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: allEvidenceIds,
          durationMs,
          summary: `Risk narrative failed (${msg}); deterministic Composite Threat Index ${explainableRisk.overallScore}/100 remains valid.`,
          confidence: explainableRisk.confidence,
          confidenceRationale: 'Computed from deterministic indicator weights.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Qualitative risk narrative unavailable due to API error.'],
          missingInformation: explainableRisk.missingInformation,
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const runProtectionAgent = async (): Promise<{
    report: AgentExecutionReport;
    data: z.infer<typeof ProtectionAgentZod> | null;
  }> => {
    const agentId: SpecialistAgentId = 'protection_recommendation';
    const agentName = 'Protection Advisor Agent';
    const t0 = Date.now();
    emit?.({
      type: 'agent_update',
      agentId,
      agentName,
      status: 'running',
      assignedEvidenceIds: allEvidenceIds,
    });

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          ...BASE_AGENT_SCHEMA_PROPS,
          immediateActions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                priority: { type: Type.STRING, enum: ['Immediate', 'High', 'Recommended'] },
                title: { type: Type.STRING },
                steps: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['priority', 'title', 'steps', 'rationale'],
            },
          },
          reportingChannels: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidencePreservationTips: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          ...Object.keys(BASE_AGENT_SCHEMA_PROPS),
          'immediateActions',
          'reportingChannels',
          'evidencePreservationTips',
        ],
      };

      const promptText = `Case: ${submission.caseTitle}
Calculated Composite Threat Index: ${explainableRisk.overallScore}/100 (${explainableRisk.severity})
Primary Typology: ${corrData?.primaryFraudTypology || 'Suspected Multi-Vector Scam'}

Deduplicated Findings:
${JSON.stringify(
  dedupResult.items.map((d) => ({
    title: d.finding.title,
    severity: d.finding.severity,
    evidenceReferences: d.finding.evidenceReferences,
    description: d.finding.description,
  })),
  null,
  2
)}

Recommend practical, prioritized containment actions, official reporting channels, and evidence preservation steps grounded in these findings.`;

      const data = await generateValidatedJson(
        ai,
        agentName,
        `You are the Protection Advisor Agent in SCAMNEXUS AI.\n${STRICT_GROUNDING_RULES}`,
        [{ text: promptText }],
        schema,
        ProtectionAgentZod,
        ThinkingLevel.LOW,
        trackModel
      );

      const durationMs = Date.now() - t0;
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'completed',
        assignedEvidenceIds: allEvidenceIds,
        durationMs,
        findingsCount: data.immediateActions.length,
        confidence: data.confidence,
      });

      return {
        report: {
          agentId,
          agentName,
          status: 'completed',
          assignedEvidenceIds: allEvidenceIds,
          durationMs,
          ...data,
        },
        data,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Protection agent error';
      emit?.({
        type: 'agent_update',
        agentId,
        agentName,
        status: 'failed',
        assignedEvidenceIds: allEvidenceIds,
        durationMs,
        errorMessage: msg,
      });
      return {
        report: {
          agentId,
          agentName,
          status: 'failed',
          assignedEvidenceIds: allEvidenceIds,
          durationMs,
          summary: `Protection Advisor Agent failed: ${msg}`,
          confidence: 'Low',
          confidenceRationale: 'Model request failed.',
          observedFacts: [],
          inferredAssumptions: [],
          findings: [],
          suspiciousIndicators: [],
          recommendations: [],
          limitations: ['Automated protection guidance failed to generate.'],
          missingInformation: [],
          errorMessage: msg,
        },
        data: null,
      };
    }
  };

  const [riskAgentRes, protAgentRes] = await Promise.all([
    runRiskAgent(),
    runProtectionAgent(),
  ]);

  concurrencyStages.push({
    stageName: 'Stage 3: Explainable Threat Scoring & Protection Advisory',
    agents: ['risk_assessment', 'protection_recommendation'],
    durationMs: Date.now() - stage3Start,
  });

  const allAgentReports: AgentExecutionReport[] = [
    msgRes.report,
    urlRes.report,
    idRes.report,
    finRes.report,
    corrReport,
    riskAgentRes.report,
    protAgentRes.report,
  ];

  const attackReconstruction: AttackReconstruction = corrData?.attackReconstruction ?? {
    scamPatternName: corrData?.primaryFraudTypology || 'Multi-Vector Social Engineering Pattern',
    overallNarrative:
      corrData?.attackFlowNarrative ||
      'Submitted artifacts show coordinated multi-channel pressure combining unsolicited outreach with financial or credential extraction.',
    stages: submission.evidence.map((ev, idx) => ({
      stageNumber: idx + 1,
      stageTitle: `Artifact Exposure: ${ev.label}`,
      classification: 'Observed' as const,
      description: `Target encountered ${ev.type.replace('_', ' ')} artifact (${ev.label}).`,
      supportingEvidenceIds: [ev.id],
      attackerTactic: 'Multi-channel engagement',
      disruptionPoint: 'Verify independently through official organization channels before taking action.',
    })),
    preventiveLessons: [
      'Never share OTPs, PINs, or remote access approvals during unsolicited calls or chats.',
      'Validate domain spelling and navigate directly to official bookmarked sites rather than clicking links in messages.',
    ],
  };

  const analysis: InvestigationAnalysis = {
    executiveSummary:
      corrData?.executiveSummary ||
      `Orchestrated analysis evaluated ${submission.evidence.length} evidence artifacts across ${
        allAgentReports.filter((r) => r.status === 'completed').length
      } specialist prompts, identifying ${dedupResult.deduplicatedFindingsCount} distinct threat indicators (Composite Threat Index: ${explainableRisk.overallScore}/100).`,
    primaryFraudTypology:
      corrData?.primaryFraudTypology || 'Multi-Vector Fraud Investigation',
    messageIntelligence: {
      findingsSummary: msgRes.data?.summary || msgRes.report.summary,
      urgencyIndicators: msgRes.data?.urgencyIndicators ?? [],
      manipulationTactics: msgRes.data?.manipulationTactics ?? [],
      impersonationCues: msgRes.data?.impersonationCues ?? [],
      suspiciousLanguageFlags: msgRes.data?.suspiciousLanguageFlags ?? [],
      moduleRiskLevel: msgRes.data?.moduleRiskLevel ?? 'Low',
    },
    urlIntelligence: {
      findingsSummary: urlRes.data?.summary || urlRes.report.summary,
      verificationNotice:
        urlRes.data?.verificationNotice ||
        'Static structural URL inspection only. No live webpage crawl, DNS lookup, or WHOIS query was performed.',
      analyzedUrls: urlRes.data?.analyzedUrls ?? [],
      moduleRiskLevel: urlRes.data?.moduleRiskLevel ?? 'Low',
    },
    identityIntelligence: {
      findingsSummary: idRes.data?.summary || idRes.report.summary,
      claimedOrganizations: idRes.data?.claimedOrganizations ?? [],
      claimedPersonas: idRes.data?.claimedPersonas ?? [],
      inconsistencies: idRes.data?.inconsistencies ?? [],
      moduleRiskLevel: idRes.data?.moduleRiskLevel ?? 'Low',
    },
    financialThreatIntelligence: {
      findingsSummary: finRes.data?.summary || finRes.report.summary,
      paymentDemands: finRes.data?.paymentDemands ?? [],
      otpOrCredentialHarvesting: finRes.data?.otpOrCredentialHarvesting ?? false,
      otpHarvestingDetails:
        finRes.data?.otpHarvestingDetails || 'No OTP or credential harvesting observed.',
      suspiciousAccountDetails: finRes.data?.suspiciousAccountDetails ?? [],
      moduleRiskLevel: finRes.data?.moduleRiskLevel ?? 'Low',
    },
    evidenceCorrelation: {
      findingsSummary: corrData?.summary || corrReport.summary,
      attackFlowNarrative:
        corrData?.attackFlowNarrative ||
        'Cross-evidence correlation mapped entity links across the submitted artifacts.',
      crossEvidenceLinks: corrData?.crossEvidenceLinks ?? [],
      corroboratedSignals: corrData?.corroboratedSignals ?? [],
      moduleRiskLevel: corrData?.moduleRiskLevel ?? 'Low',
    },
    riskIntelligence: {
      riskScore: explainableRisk.overallScore,
      severity: explainableRisk.severity,
      confidence: explainableRisk.confidence,
      scoreExplanation:
        riskAgentRes.data?.scoreNarrative || explainableRisk.formulaDescription,
      scoreFactors: explainableRisk.indicators.map((ind) => ({
        factor: ind.title,
        category: ind.category,
        impactPoints: ind.appliedPoints,
        rationale: ind.rationale,
      })),
    },
    protectionAdvisor: {
      immediateActions: protAgentRes.data?.immediateActions ?? [
        {
          priority: 'Immediate',
          title: 'Halt transfers and withhold OTPs',
          steps: 'Do not authorize pending payments or click unverified links.',
          rationale: 'Preventative containment safeguard.',
        },
      ],
      reportingChannels: protAgentRes.data?.reportingChannels ?? [],
      evidencePreservationTips: protAgentRes.data?.evidencePreservationTips ?? [],
    },
    extractedEntities: corrData?.extractedEntities ?? {
      phoneNumbers: [],
      urlsAndDomains: [],
      claimedOrganizations: [],
      paymentDetails: [],
      emailAddresses: [],
    },
  };

  const correlationGraph = buildCorrelationGraph(submission.evidence, analysis);

  const completedAt = new Date().toISOString();
  const totalDurationMs = Date.now() - startMs;
  const shortCode = `SNX-${Math.floor(1000 + Math.random() * 9000)}`;

  const record: InvestigationRecord = {
    id: randomUUID(),
    caseCode: shortCode,
    caseTitle: submission.caseTitle,
    caseNotes: submission.caseNotes ?? '',
    createdAt: completedAt,
    updatedAt: completedAt,
    evidence: submission.evidence,
    analysis,
    correlationGraph,
    attackReconstruction,
    orchestration: {
      orchestrationId,
      startedAt,
      completedAt,
      totalDurationMs,
      executionDisclosure: formatExecutionDisclosure(usedModels),
      concurrencyStages,
      agentReports: allAgentReports,
      deduplicationStats: {
        rawFindingsCount: dedupResult.rawFindingsCount,
        deduplicatedFindingsCount: dedupResult.deduplicatedFindingsCount,
        duplicatesMergedCount: dedupResult.duplicatesMergedCount,
      },
      deduplicatedFindings: dedupResult.items.map((i) => i.finding),
      conflictingConclusions: conflicts,
      explainableRisk,
    },
  };

  emit?.({ type: 'complete', record });
  return record;
}
