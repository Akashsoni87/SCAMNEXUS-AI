import { z } from 'zod';

export const EvidenceTypeSchema = z.enum([
  'sms_whatsapp',
  'url',
  'email',
  'call_transcript',
  'payment_request',
  'file',
]);

export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'message/rfc822',
  'application/json',
] as const;

export const EvidenceItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: EvidenceTypeSchema,
  label: z.string().min(1).max(160),
  createdAt: z.string(),
  // SMS / WhatsApp
  channel: z.enum(['SMS', 'WhatsApp', 'Telegram', 'Other']).optional(),
  senderPhoneOrHandle: z.string().max(120).optional(),
  recipientPhoneOrHandle: z.string().max(120).optional(),
  messageTimestamp: z.string().max(80).optional(),
  messageText: z.string().max(15000).optional(),
  // URL
  url: z.string().max(2048).optional(),
  urlContext: z.string().max(2000).optional(),
  // Email
  emailSubject: z.string().max(300).optional(),
  emailFrom: z.string().max(240).optional(),
  emailReplyTo: z.string().max(240).optional(),
  emailTo: z.string().max(240).optional(),
  emailBody: z.string().max(25000).optional(),
  // Call Transcript
  callerNumber: z.string().max(120).optional(),
  claimedIdentity: z.string().max(200).optional(),
  callDuration: z.string().max(60).optional(),
  transcriptText: z.string().max(25000).optional(),
  // Payment Request
  paymentAmount: z.string().max(80).optional(),
  paymentCurrency: z.string().max(16).optional(),
  paymentMethod: z.string().max(80).optional(),
  payeeIdentifier: z.string().max(240).optional(),
  beneficiaryName: z.string().max(160).optional(),
  otpRequested: z.boolean().optional(),
  paymentNotes: z.string().max(4000).optional(),
  // Uploaded File / Screenshot
  fileName: z.string().max(255).optional(),
  fileMimeType: z.string().max(120).optional(),
  fileSizeBytes: z.number().int().nonnegative().max(8 * 1024 * 1024).optional(),
  fileBase64: z.string().max(11 * 1024 * 1024).optional(),
  fileTextPreview: z.string().max(20000).optional(),
  fileNotes: z.string().max(2000).optional(),
});

export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const InvestigationSubmissionSchema = z.object({
  caseTitle: z.string().min(1, 'Case title is required').max(160),
  caseNotes: z.string().max(4000).optional().default(''),
  evidence: z
    .array(EvidenceItemSchema)
    .min(1, 'At least one piece of evidence is required')
    .max(25, 'Maximum 25 evidence items per investigation'),
});

export type InvestigationSubmission = z.infer<typeof InvestigationSubmissionSchema>;

export const ModuleRiskLevelSchema = z.enum(['Low', 'Medium', 'High', 'Critical']);
export type ModuleRiskLevel = z.infer<typeof ModuleRiskLevelSchema>;

export const SpecialistAgentIdSchema = z.enum([
  'message_analysis',
  'url_analysis',
  'identity_verification',
  'financial_analysis',
  'evidence_correlation',
  'risk_assessment',
  'protection_recommendation',
]);

export type SpecialistAgentId = z.infer<typeof SpecialistAgentIdSchema>;

export const AgentStatusSchema = z.enum([
  'pending',
  'running',
  'completed',
  'skipped',
  'failed',
]);

export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const AgentFindingSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  evidenceReferences: z.array(z.string()),
  classification: z.enum(['observed_fact', 'inferred_hypothesis']),
  corroboratedByAgents: z.array(SpecialistAgentIdSchema).optional(),
});

export type AgentFinding = z.infer<typeof AgentFindingSchema>;

export const AgentFactSchema = z.object({
  statement: z.string(),
  evidenceIds: z.array(z.string()),
});

export const AgentAssumptionSchema = z.object({
  statement: z.string(),
  basis: z.string(),
  uncertainty: z.string(),
});

export const AgentExecutionReportSchema = z.object({
  agentId: SpecialistAgentIdSchema,
  agentName: z.string(),
  status: AgentStatusSchema,
  assignedEvidenceIds: z.array(z.string()),
  durationMs: z.number().int().nonnegative(),
  summary: z.string(),
  confidence: z.enum(['Low', 'Medium', 'High']),
  confidenceRationale: z.string(),
  observedFacts: z.array(AgentFactSchema),
  inferredAssumptions: z.array(AgentAssumptionSchema),
  findings: z.array(AgentFindingSchema),
  suspiciousIndicators: z.array(z.string()).optional().default([]),
  recommendations: z.array(z.string()).optional().default([]),
  limitations: z.array(z.string()),
  missingInformation: z.array(z.string()),
  errorMessage: z.string().optional(),
});

export type AgentExecutionReport = z.infer<typeof AgentExecutionReportSchema>;

export const ConflictingConclusionSchema = z.object({
  topic: z.string(),
  agentA: z.string(),
  positionA: z.string(),
  agentB: z.string(),
  positionB: z.string(),
  resolutionNote: z.string(),
});

export type ConflictingConclusion = z.infer<typeof ConflictingConclusionSchema>;

export const ExplainableIndicatorScoreSchema = z.object({
  indicatorId: z.string(),
  title: z.string(),
  category: z.string(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  classification: z.enum(['observed_fact', 'inferred_hypothesis']),
  supportingEvidenceIds: z.array(z.string()),
  contributingAgents: z.array(z.string()),
  basePoints: z.number(),
  corroborationBonus: z.number(),
  appliedPoints: z.number(),
  rationale: z.string(),
});

export type ExplainableIndicatorScore = z.infer<typeof ExplainableIndicatorScoreSchema>;

export const ExplainableRiskCalculationSchema = z.object({
  overallScore: z.number().int().min(0).max(100),
  rawUncappedPoints: z.number(),
  severity: ModuleRiskLevelSchema,
  riskCategoryLabel: z.string().optional(),
  confidence: z.enum(['Low', 'Medium', 'High']),
  uncertaintyMargin: z.number().int().min(0).max(40),
  uncertaintyDrivers: z.array(z.string()),
  missingInformation: z.array(z.string()),
  formulaDescription: z.string(),
  categoryTotals: z.array(
    z.object({
      category: z.string(),
      points: z.number(),
      maxCategoryContribution: z.number(),
    })
  ),
  indicators: z.array(ExplainableIndicatorScoreSchema),
});

export type ExplainableRiskCalculation = z.infer<typeof ExplainableRiskCalculationSchema>;

export const AttackReconstructionStageSchema = z.object({
  stageNumber: z.number().int().positive(),
  stageTitle: z.string(),
  classification: z.enum(['Observed', 'AI-inferred']),
  description: z.string(),
  supportingEvidenceIds: z.array(z.string()),
  attackerTactic: z.string(),
  disruptionPoint: z.string(),
});

export type AttackReconstructionStage = z.infer<typeof AttackReconstructionStageSchema>;

export const AttackReconstructionSchema = z.object({
  scamPatternName: z.string(),
  overallNarrative: z.string(),
  stages: z.array(AttackReconstructionStageSchema),
  preventiveLessons: z.array(z.string()),
});

export type AttackReconstruction = z.infer<typeof AttackReconstructionSchema>;

export const OrchestrationMetadataSchema = z.object({
  orchestrationId: z.string(),
  startedAt: z.string(),
  completedAt: z.string(),
  totalDurationMs: z.number().int().nonnegative(),
  executionDisclosure: z.string().optional(),
  concurrencyStages: z.array(
    z.object({
      stageName: z.string(),
      agents: z.array(SpecialistAgentIdSchema),
      durationMs: z.number().int().nonnegative(),
    })
  ),
  agentReports: z.array(AgentExecutionReportSchema),
  deduplicationStats: z.object({
    rawFindingsCount: z.number().int().nonnegative(),
    deduplicatedFindingsCount: z.number().int().nonnegative(),
    duplicatesMergedCount: z.number().int().nonnegative(),
  }),
  deduplicatedFindings: z.array(AgentFindingSchema),
  conflictingConclusions: z.array(ConflictingConclusionSchema),
  explainableRisk: ExplainableRiskCalculationSchema,
});

export type OrchestrationMetadata = z.infer<typeof OrchestrationMetadataSchema>;

export const InvestigationAnalysisSchema = z.object({
  executiveSummary: z.string().min(1),
  primaryFraudTypology: z.string().min(1),
  messageIntelligence: z.object({
    findingsSummary: z.string(),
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
  }),
  urlIntelligence: z.object({
    findingsSummary: z.string(),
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
  }),
  identityIntelligence: z.object({
    findingsSummary: z.string(),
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
  }),
  financialThreatIntelligence: z.object({
    findingsSummary: z.string(),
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
  }),
  evidenceCorrelation: z.object({
    findingsSummary: z.string(),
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
    moduleRiskLevel: ModuleRiskLevelSchema,
  }),
  riskIntelligence: z.object({
    riskScore: z.number().int().min(0).max(100),
    severity: ModuleRiskLevelSchema,
    confidence: z.enum(['Low', 'Medium', 'High']),
    scoreExplanation: z.string(),
    scoreFactors: z.array(
      z.object({
        factor: z.string(),
        category: z.string(),
        impactPoints: z.number().int().min(0).max(100),
        rationale: z.string(),
      })
    ),
  }),
  protectionAdvisor: z.object({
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
  }),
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
});

export type InvestigationAnalysis = z.infer<typeof InvestigationAnalysisSchema>;

export const CorrelationNodeTypeSchema = z.enum([
  'message',
  'phone',
  'url',
  'domain',
  'organization',
  'payment',
  'email',
]);

export type CorrelationNodeType = z.infer<typeof CorrelationNodeTypeSchema>;

export const CorrelationNodeSchema = z.object({
  id: z.string(),
  type: CorrelationNodeTypeSchema,
  label: z.string(),
  sublabel: z.string().optional(),
  evidenceIds: z.array(z.string()),
  riskFlagged: z.boolean(),
});

export type CorrelationNode = z.infer<typeof CorrelationNodeSchema>;

export const RelationshipLabelSchema = z.enum([
  'Observed',
  'AI-inferred',
  'Independently verified',
]);

export type RelationshipLabel = z.infer<typeof RelationshipLabelSchema>;

export const CorrelationEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  relation: z.string(),
  relationshipType: RelationshipLabelSchema.optional().default('Observed'),
  explanation: z.string().optional().default(''),
  evidenceIds: z.array(z.string()),
});

export type CorrelationEdge = z.infer<typeof CorrelationEdgeSchema>;

export const CorrelationGraphSchema = z.object({
  nodes: z.array(CorrelationNodeSchema),
  edges: z.array(CorrelationEdgeSchema),
  summary: z.object({
    totalEntities: z.number().int(),
    totalLinks: z.number().int(),
    sharedEntitiesCount: z.number().int(),
    observedLinksCount: z.number().int().optional(),
    inferredLinksCount: z.number().int().optional(),
    verifiedLinksCount: z.number().int().optional(),
  }),
});

export type CorrelationGraph = z.infer<typeof CorrelationGraphSchema>;

export const InvestigationRecordSchema = z.object({
  id: z.string(),
  caseCode: z.string(),
  caseTitle: z.string(),
  caseNotes: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  evidence: z.array(EvidenceItemSchema),
  analysis: InvestigationAnalysisSchema,
  correlationGraph: CorrelationGraphSchema,
  orchestration: OrchestrationMetadataSchema.optional(),
  attackReconstruction: AttackReconstructionSchema.optional(),
});

export type InvestigationRecord = z.infer<typeof InvestigationRecordSchema>;
