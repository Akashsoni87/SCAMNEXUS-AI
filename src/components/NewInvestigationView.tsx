import { useEffect, useState, useRef, type ChangeEvent } from 'react';
import {
  FileUp,
  Globe,
  Mail,
  MessageSquare,
  MessageCircle,
  PhoneCall,
  Plus,
  ShieldAlert,
  Trash2,
  Wallet,
  X,
  FileText,
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  SkipForward,
  Pencil,
} from 'lucide-react';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  type AgentStatus,
  type EvidenceItem,
  type EvidenceType,
  type InvestigationRecord,
  type SpecialistAgentId,
} from '../../shared/investigationSchema';
import { SAMPLE_SCENARIOS, type SampleScenario } from '../data/sampleInvestigations';

interface NewInvestigationViewProps {
  onInvestigationComplete: (record: InvestigationRecord) => void;
  initialScenario?: SampleScenario | null;
  onScenarioConsumed?: () => void;
}

interface LiveAgentProgress {
  agentId: SpecialistAgentId;
  agentName: string;
  status: AgentStatus;
  assignedEvidenceIds: string[];
  durationMs?: number;
  findingsCount?: number;
  confidence?: 'Low' | 'Medium' | 'High';
  errorMessage?: string;
}

type ComposerTabId = 'sms' | 'whatsapp' | 'url' | 'email' | 'call_transcript' | 'payment_request' | 'file';

const COMPOSER_TABS: {
  id: ComposerTabId;
  evidenceType: EvidenceType;
  label: string;
  shortLabel: string;
  icon: typeof MessageSquare;
}[] = [
  { id: 'sms', evidenceType: 'sms_whatsapp', label: 'SMS Message', shortLabel: 'SMS', icon: MessageSquare },
  { id: 'whatsapp', evidenceType: 'sms_whatsapp', label: 'WhatsApp Message', shortLabel: 'WhatsApp', icon: MessageCircle },
  { id: 'url', evidenceType: 'url', label: 'Suspicious URL', shortLabel: 'URL', icon: Globe },
  { id: 'email', evidenceType: 'email', label: 'Email Content', shortLabel: 'Email', icon: Mail },
  { id: 'call_transcript', evidenceType: 'call_transcript', label: 'Call Transcript', shortLabel: 'Call Log', icon: PhoneCall },
  { id: 'payment_request', evidenceType: 'payment_request', label: 'Payment Request', shortLabel: 'Payment', icon: Wallet },
  { id: 'file', evidenceType: 'file', label: 'Screenshot / File', shortLabel: 'File', icon: FileUp },
];

const MAX_FILE_BYTES = 6 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Failed to read text from ${file.name}`));
    reader.readAsText(file);
  });
}

export function NewInvestigationView({
  onInvestigationComplete,
  initialScenario,
  onScenarioConsumed,
}: NewInvestigationViewProps) {
  const [caseTitle, setCaseTitle] = useState('');
  const [caseNotes, setCaseNotes] = useState('');
  const [evidenceList, setEvidenceList] = useState<EvidenceItem[]>([]);
  const [activeTab, setActiveTab] = useState<ComposerTabId>('sms');
  const [editingEvidenceId, setEditingEvidenceId] = useState<string | null>(null);

  const [evLabel, setEvLabel] = useState('');

  // SMS / WhatsApp
  const [senderPhoneOrHandle, setSenderPhoneOrHandle] = useState('');
  const [recipientPhoneOrHandle, setRecipientPhoneOrHandle] = useState('');
  const [messageTimestamp, setMessageTimestamp] = useState('');
  const [messageText, setMessageText] = useState('');

  // URL
  const [urlValue, setUrlValue] = useState('');
  const [urlContext, setUrlContext] = useState('');

  // Email
  const [emailSubject, setEmailSubject] = useState('');
  const [emailFrom, setEmailFrom] = useState('');
  const [emailReplyTo, setEmailReplyTo] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Call transcript
  const [callerNumber, setCallerNumber] = useState('');
  const [claimedIdentity, setClaimedIdentity] = useState('');
  const [callDuration, setCallDuration] = useState('');
  const [transcriptText, setTranscriptText] = useState('');

  // Payment request
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentCurrency, setPaymentCurrency] = useState('USD');
  const [paymentMethod, setPaymentMethod] = useState('Bank Wire');
  const [payeeIdentifier, setPayeeIdentifier] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [paymentNotes, setPaymentNotes] = useState('');

  // File upload
  const [pendingFile, setPendingFile] = useState<{
    fileName: string;
    fileMimeType: string;
    fileSizeBytes: number;
    fileBase64?: string;
    fileTextPreview?: string;
  } | null>(null);
  const [fileNotes, setFileNotes] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const [currentStage, setCurrentStage] = useState<string>('');
  const [stageMessage, setStageMessage] = useState<string>('');
  const [executionDisclosure, setExecutionDisclosure] = useState<string>('');
  const [liveAgents, setLiveAgents] = useState<LiveAgentProgress[]>([]);

  useEffect(() => {
    if (initialScenario) {
      handleLoadSample(initialScenario);
      onScenarioConsumed?.();
    }
  }, [initialScenario]);

  const nextEvidenceId = () => `ev_${evidenceList.length + 1}_${Date.now().toString(36).slice(-4)}`;

  const resetComposerFields = () => {
    setEditingEvidenceId(null);
    setEvLabel('');
    setSenderPhoneOrHandle('');
    setRecipientPhoneOrHandle('');
    setMessageTimestamp('');
    setMessageText('');
    setUrlValue('');
    setUrlContext('');
    setEmailSubject('');
    setEmailFrom('');
    setEmailReplyTo('');
    setEmailTo('');
    setEmailBody('');
    setCallerNumber('');
    setClaimedIdentity('');
    setCallDuration('');
    setTranscriptText('');
    setPaymentAmount('');
    setPayeeIdentifier('');
    setBeneficiaryName('');
    setOtpRequested(false);
    setPaymentNotes('');
    setPendingFile(null);
    setFileNotes('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleEditEvidence = (item: EvidenceItem) => {
    setFormError(null);
    setEditingEvidenceId(item.id);
    setEvLabel(item.label);

    if (item.type === 'sms_whatsapp') {
      setActiveTab(item.channel === 'WhatsApp' ? 'whatsapp' : 'sms');
      setSenderPhoneOrHandle(item.senderPhoneOrHandle ?? '');
      setRecipientPhoneOrHandle(item.recipientPhoneOrHandle ?? '');
      setMessageTimestamp(item.messageTimestamp ?? '');
      setMessageText(item.messageText ?? '');
    } else if (item.type === 'url') {
      setActiveTab('url');
      setUrlValue(item.url ?? '');
      setUrlContext(item.urlContext ?? '');
    } else if (item.type === 'email') {
      setActiveTab('email');
      setEmailSubject(item.emailSubject ?? '');
      setEmailFrom(item.emailFrom ?? '');
      setEmailReplyTo(item.emailReplyTo ?? '');
      setEmailTo(item.emailTo ?? '');
      setEmailBody(item.emailBody ?? '');
    } else if (item.type === 'call_transcript') {
      setActiveTab('call_transcript');
      setCallerNumber(item.callerNumber ?? '');
      setClaimedIdentity(item.claimedIdentity ?? '');
      setCallDuration(item.callDuration ?? '');
      setTranscriptText(item.transcriptText ?? '');
    } else if (item.type === 'payment_request') {
      setActiveTab('payment_request');
      setPaymentAmount(item.paymentAmount ?? '');
      setPaymentCurrency(item.paymentCurrency ?? 'USD');
      setPaymentMethod(item.paymentMethod ?? 'Bank Wire');
      setPayeeIdentifier(item.payeeIdentifier ?? '');
      setBeneficiaryName(item.beneficiaryName ?? '');
      setOtpRequested(Boolean(item.otpRequested));
      setPaymentNotes(item.paymentNotes ?? '');
    } else if (item.type === 'file') {
      setActiveTab('file');
      setPendingFile({
        fileName: item.fileName ?? item.label,
        fileMimeType: item.fileMimeType ?? 'application/octet-stream',
        fileSizeBytes: item.fileSizeBytes ?? 0,
        fileBase64: item.fileBase64,
        fileTextPreview: item.fileTextPreview,
      });
      setFileNotes(item.fileNotes ?? '');
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    let mimeType = file.type;
    if (!mimeType && file.name.toLowerCase().endsWith('.eml')) {
      mimeType = 'message/rfc822';
    } else if (!mimeType && file.name.toLowerCase().endsWith('.txt')) {
      mimeType = 'text/plain';
    }

    if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(mimeType)) {
      setFormError(
        `Unsupported file format (${mimeType || 'unknown'}). Allowed: PNG, JPEG, WEBP, GIF, PDF, TXT, CSV, EML, JSON.`
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setFormError(`File "${file.name}" exceeds the 6 MB limit.`);
      return;
    }

    try {
      const isText =
        mimeType.startsWith('text/') ||
        mimeType === 'message/rfc822' ||
        mimeType === 'application/json';

      if (isText) {
        const textContent = await readFileAsText(file);
        setPendingFile({
          fileName: file.name,
          fileMimeType: mimeType,
          fileSizeBytes: file.size,
          fileTextPreview: textContent.slice(0, 18000),
        });
      } else {
        const base64 = await readFileAsBase64(file);
        setPendingFile({
          fileName: file.name,
          fileMimeType: mimeType,
          fileSizeBytes: file.size,
          fileBase64: base64,
        });
      }

      if (!evLabel.trim()) {
        setEvLabel(file.name);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to read selected file.');
    }
  };

  const handleSaveEvidence = () => {
    setFormError(null);
    const id = editingEvidenceId ?? nextEvidenceId();
    const now = new Date().toISOString();
    let builtItem: EvidenceItem | null = null;

    if (activeTab === 'sms' || activeTab === 'whatsapp') {
      if (!messageText.trim()) {
        setFormError('Enter the message text before adding.');
        return;
      }
      const channel = activeTab === 'whatsapp' ? 'WhatsApp' : 'SMS';
      builtItem = {
        id,
        type: 'sms_whatsapp',
        label: evLabel.trim() || `${channel} Message from ${senderPhoneOrHandle.trim() || 'Unknown'}`,
        createdAt: now,
        channel,
        senderPhoneOrHandle: senderPhoneOrHandle.trim() || undefined,
        recipientPhoneOrHandle: recipientPhoneOrHandle.trim() || undefined,
        messageTimestamp: messageTimestamp.trim() || undefined,
        messageText: messageText.trim(),
      };
    } else if (activeTab === 'url') {
      if (!urlValue.trim()) {
        setFormError('Enter a suspicious URL to inspect.');
        return;
      }
      builtItem = {
        id,
        type: 'url',
        label: evLabel.trim() || `Suspicious URL (${urlValue.trim().slice(0, 48)})`,
        createdAt: now,
        url: urlValue.trim(),
        urlContext: urlContext.trim() || undefined,
      };
    } else if (activeTab === 'email') {
      if (!emailBody.trim() && !emailSubject.trim()) {
        setFormError('Provide at least the email subject or body content.');
        return;
      }
      builtItem = {
        id,
        type: 'email',
        label: evLabel.trim() || emailSubject.trim() || `Email from ${emailFrom.trim() || 'Unknown'}`,
        createdAt: now,
        emailSubject: emailSubject.trim() || undefined,
        emailFrom: emailFrom.trim() || undefined,
        emailReplyTo: emailReplyTo.trim() || undefined,
        emailTo: emailTo.trim() || undefined,
        emailBody: emailBody.trim() || undefined,
      };
    } else if (activeTab === 'call_transcript') {
      if (!transcriptText.trim()) {
        setFormError('Paste or enter the call transcript before adding.');
        return;
      }
      builtItem = {
        id,
        type: 'call_transcript',
        label: evLabel.trim() || `Call Transcript (${claimedIdentity.trim() || callerNumber.trim() || 'Unknown Caller'})`,
        createdAt: now,
        callerNumber: callerNumber.trim() || undefined,
        claimedIdentity: claimedIdentity.trim() || undefined,
        callDuration: callDuration.trim() || undefined,
        transcriptText: transcriptText.trim(),
      };
    } else if (activeTab === 'payment_request') {
      if (!payeeIdentifier.trim() && !paymentAmount.trim() && !paymentNotes.trim()) {
        setFormError('Provide payment details (account/handle, amount, or demand context).');
        return;
      }
      builtItem = {
        id,
        type: 'payment_request',
        label:
          evLabel.trim() ||
          `Payment Request (${paymentCurrency} ${paymentAmount.trim() || 'Unspecified'} · ${paymentMethod})`,
        createdAt: now,
        paymentAmount: paymentAmount.trim() || undefined,
        paymentCurrency: paymentCurrency.trim() || 'USD',
        paymentMethod: paymentMethod.trim() || undefined,
        payeeIdentifier: payeeIdentifier.trim() || undefined,
        beneficiaryName: beneficiaryName.trim() || undefined,
        otpRequested,
        paymentNotes: paymentNotes.trim() || undefined,
      };
    } else if (activeTab === 'file') {
      if (!pendingFile) {
        setFormError('Select a screenshot or evidence file to attach.');
        return;
      }
      builtItem = {
        id,
        type: 'file',
        label: evLabel.trim() || pendingFile.fileName,
        createdAt: now,
        fileName: pendingFile.fileName,
        fileMimeType: pendingFile.fileMimeType,
        fileSizeBytes: pendingFile.fileSizeBytes,
        fileBase64: pendingFile.fileBase64,
        fileTextPreview: pendingFile.fileTextPreview,
        fileNotes: fileNotes.trim() || undefined,
      };
    }

    if (!builtItem) return;

    if (editingEvidenceId) {
      setEvidenceList((prev) =>
        prev.map((item) => (item.id === editingEvidenceId ? builtItem : item))
      );
    } else {
      setEvidenceList((prev) => [...prev, builtItem]);
    }
    resetComposerFields();
  };

  const handleLoadSample = (scenario: SampleScenario) => {
    setSubmitError(null);
    setFormError(null);
    resetComposerFields();
    setCaseTitle(scenario.caseTitle);
    setCaseNotes(scenario.caseNotes);
    setEvidenceList(
      scenario.evidence.map((item, idx) => ({
        ...item,
        id: `ev_${idx + 1}`,
        createdAt: new Date().toISOString(),
      }))
    );
  };

  const handleRemoveEvidence = (id: string) => {
    if (editingEvidenceId === id) {
      resetComposerFields();
    }
    setEvidenceList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRunInvestigation = async () => {
    setSubmitError(null);
    if (evidenceList.length === 0) {
      setSubmitError('Add at least one piece of evidence before starting the investigation.');
      return;
    }

    const effectiveTitle =
      caseTitle.trim() ||
      `Fraud Investigation · ${evidenceList[0].label.slice(0, 60)}`;

    setIsAnalyzing(true);
    setCurrentStage('Initializing Investigation Orchestrator...');
    setStageMessage('Validating evidence payload and assigning artifacts to specialist prompts.');
    setExecutionDisclosure('');
    setLiveAgents([]);

    try {
      const response = await fetch('/api/investigations/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: effectiveTitle,
          caseNotes: caseNotes.trim(),
          evidence: evidenceList,
        }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload?.error || `Investigation failed with status ${response.status}`);
      }

      if (!response.body) {
        throw new Error('Streaming response body unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedRecord: InvestigationRecord | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const chunk of lines) {
          const dataLine = chunk
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          const jsonText = dataLine.slice(6).trim();
          if (!jsonText) continue;

          const event = JSON.parse(jsonText);

          if (event.type === 'init') {
            setExecutionDisclosure(event.executionDisclosure || '');
            setLiveAgents(
              (event.agents || []).map(
                (a: {
                  agentId: SpecialistAgentId;
                  agentName: string;
                  assignedEvidenceIds: string[];
                }) => ({
                  agentId: a.agentId,
                  agentName: a.agentName,
                  status: 'pending' as AgentStatus,
                  assignedEvidenceIds: a.assignedEvidenceIds,
                })
              )
            );
          } else if (event.type === 'stage') {
            setCurrentStage(event.stageName);
            setStageMessage(event.message);
          } else if (event.type === 'agent_update') {
            setLiveAgents((prev) =>
              prev.map((a) =>
                a.agentId === event.agentId
                  ? {
                      ...a,
                      status: event.status,
                      durationMs: event.durationMs,
                      findingsCount: event.findingsCount,
                      confidence: event.confidence,
                      errorMessage: event.errorMessage,
                    }
                  : a
              )
            );
          } else if (event.type === 'complete') {
            completedRecord = event.record as InvestigationRecord;
          } else if (event.type === 'error') {
            throw new Error(event.error || 'Orchestration error.');
          }
        }
      }

      if (!completedRecord) {
        throw new Error('Investigation stream ended without returning a completed dossier.');
      }

      onInvestigationComplete(completedRecord);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to complete AI investigation.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const completedAgentsCount = liveAgents.filter(
    (a) => a.status === 'completed' || a.status === 'skipped' || a.status === 'failed'
  ).length;
  const progressPct =
    liveAgents.length > 0 ? Math.round((completedAgentsCount / liveAgents.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between border-b border-cyan-500/20 pb-5">
        <div>
          <p className="text-xs font-mono font-medium text-cyan-400">
            MULTI-ARTIFACT EVIDENCE INTAKE
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            New Fraud Investigation
          </h1>
          <p className="mt-1 text-sm text-slate-300 max-w-2xl">
            Submit SMS, WhatsApp messages, suspicious URLs, emails, call transcripts, payment requests, and screenshots. Add, edit, or remove artifacts before dispatching the orchestrator.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleRunInvestigation}
            disabled={isAnalyzing || evidenceList.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 shadow-[0_0_20px_-4px_rgba(34,211,238,0.45)] transition-colors whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Orchestrating Agents...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Run Investigation ({evidenceList.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Multi-Agent Execution Panel */}
      {isAnalyzing && (
        <section
          aria-live="polite"
          className="cyber-glass rounded-xl p-5 space-y-4 border-cyan-400/40"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-mono font-semibold text-cyan-300">
                {currentStage || 'Orchestrating Multi-Agent Pipeline'}
              </p>
              <p className="text-sm font-medium text-slate-100 mt-0.5">
                {stageMessage}
              </p>
              {executionDisclosure && (
                <p className="text-[11px] text-slate-400 mt-1">{executionDisclosure}</p>
              )}
            </div>
            <div className="text-right font-mono text-xs text-cyan-200 tabular-nums shrink-0">
              {completedAgentsCount} / {liveAgents.length || 7} agents finalized ({progressPct}%)
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
              style={{ width: `${Math.max(6, progressPct)}%` }}
            />
          </div>

          {liveAgents.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 pt-1">
              {liveAgents.map((agent) => (
                <div
                  key={agent.agentId}
                  className="cyber-glass-subtle rounded-md px-3 py-2.5 flex items-start gap-2.5"
                >
                  <div className="mt-0.5 shrink-0">
                    {agent.status === 'running' && (
                      <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                    )}
                    {agent.status === 'completed' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    {agent.status === 'skipped' && (
                      <SkipForward className="w-4 h-4 text-slate-500" />
                    )}
                    {agent.status === 'failed' && (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                    {agent.status === 'pending' && (
                      <Clock className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-100 truncate">
                      {agent.agentName}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                      {agent.status.toUpperCase()}
                      {typeof agent.durationMs === 'number'
                        ? ` · ${(agent.durationMs / 1000).toFixed(1)}s`
                        : ''}
                      {typeof agent.findingsCount === 'number'
                        ? ` · ${agent.findingsCount} signals`
                        : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 text-rose-400 shrink-0" />
          <div className="flex-1">
            <p className="font-medium">Investigation Error</p>
            <p className="mt-0.5 text-rose-300">{submitError}</p>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-300 hover:text-rose-100 p-1"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sample Scenarios Quick Bar */}
      <div className="cyber-glass rounded-xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Load Synthetic Demo Investigation
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Populate realistic multi-channel fraud artifacts to test the 7 specialist Gemini prompts and threat correlation engine.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {SAMPLE_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => handleLoadSample(sc)}
                className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left 7 cols: Case Metadata & Evidence Composer */}
        <div className="xl:col-span-7 space-y-6">
          <section className="cyber-glass rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">Case Context</h2>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label
                  htmlFor="case-title"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Investigation Title
                </label>
                <input
                  id="case-title"
                  type="text"
                  value={caseTitle}
                  onChange={(e) => setCaseTitle(e.target.value)}
                  placeholder="e.g., Impersonated Bank KYC SMS & UPI Validation Demand"
                  className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="case-notes"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Investigator Notes & Incident Timeline (Optional)
                </label>
                <textarea
                  id="case-notes"
                  rows={2}
                  value={caseNotes}
                  onChange={(e) => setCaseNotes(e.target.value)}
                  placeholder="Summarize how the target encountered the scam, actions already taken, or key questions..."
                  className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          </section>

          <section className="cyber-glass rounded-xl overflow-hidden">
            <div className="border-b border-cyan-500/20 px-5 pt-4 pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-100">
                    {editingEvidenceId ? `Edit Evidence Artifact (${editingEvidenceId})` : 'Add Evidence Artifact'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Choose an evidence category and append or update artifacts in this case.
                  </p>
                </div>
                {editingEvidenceId && (
                  <button
                    type="button"
                    onClick={resetComposerFields}
                    className="text-xs font-medium text-amber-300 hover:text-amber-200 whitespace-nowrap"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5 bg-slate-950/80 border border-slate-800 p-1 rounded-lg">
                {COMPOSER_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setFormError(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {formError && (
                <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Artifact Label (Optional)
                </label>
                <input
                  type="text"
                  value={evLabel}
                  onChange={(e) => setEvLabel(e.target.value)}
                  placeholder="Short descriptive name (auto-generated if left blank)"
                  className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {(activeTab === 'sms' || activeTab === 'whatsapp') && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Sender Phone / Handle
                      </label>
                      <input
                        type="text"
                        value={senderPhoneOrHandle}
                        onChange={(e) => setSenderPhoneOrHandle(e.target.value)}
                        placeholder="+1-555-0192 or @handle"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Recipient
                      </label>
                      <input
                        type="text"
                        value={recipientPhoneOrHandle}
                        onChange={(e) => setRecipientPhoneOrHandle(e.target.value)}
                        placeholder="Target Mobile"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Timestamp
                      </label>
                      <input
                        type="text"
                        value={messageTimestamp}
                        onChange={(e) => setMessageTimestamp(e.target.value)}
                        placeholder="2026-12-04 10:15"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {activeTab === 'whatsapp' ? 'WhatsApp' : 'SMS'} Message Text <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      rows={4}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder={`Paste the exact ${activeTab === 'whatsapp' ? 'WhatsApp' : 'SMS'} message received...`}
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'url' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Suspicious URL <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={urlValue}
                      onChange={(e) => setUrlValue(e.target.value)}
                      placeholder="https://secure-account-verify.example.top/login"
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Observed Context / Where It Appeared
                    </label>
                    <textarea
                      rows={3}
                      value={urlContext}
                      onChange={(e) => setUrlContext(e.target.value)}
                      placeholder="Describe what the page asks for (login, card details, APK) or which message contained it..."
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'email' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        From (Display Name & Email)
                      </label>
                      <input
                        type="text"
                        value={emailFrom}
                        onChange={(e) => setEmailFrom(e.target.value)}
                        placeholder="Support <alerts@bank-verify-desk.com>"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Reply-To Address
                      </label>
                      <input
                        type="text"
                        value={emailReplyTo}
                        onChange={(e) => setEmailReplyTo(e.target.value)}
                        placeholder="external-desk@gmail.com"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Subject Line
                      </label>
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        placeholder="URGENT: Wire Settlement Required Before EOD"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Recipient (To)
                      </label>
                      <input
                        type="text"
                        value={emailTo}
                        onChange={(e) => setEmailTo(e.target.value)}
                        placeholder="target@company.com"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Email Body & Header Excerpts <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      rows={5}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      placeholder="Paste full email text, signature, and any SPF/DKIM notes..."
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'call_transcript' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Caller Phone Number
                      </label>
                      <input
                        type="text"
                        value={callerNumber}
                        onChange={(e) => setCallerNumber(e.target.value)}
                        placeholder="+1-800-555-0149"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Claimed Identity / Org
                      </label>
                      <input
                        type="text"
                        value={claimedIdentity}
                        onChange={(e) => setClaimedIdentity(e.target.value)}
                        placeholder="Bank Fraud Dept"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Call Duration
                      </label>
                      <input
                        type="text"
                        value={callDuration}
                        onChange={(e) => setCallDuration(e.target.value)}
                        placeholder="05m 30s"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Call Transcript <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      rows={5}
                      value={transcriptText}
                      onChange={(e) => setTranscriptText(e.target.value)}
                      placeholder="Caller: ...&#10;Target: ..."
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'payment_request' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Requested Amount
                      </label>
                      <input
                        type="text"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="2500.00"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Currency
                      </label>
                      <select
                        value={paymentCurrency}
                        onChange={(e) => setPaymentCurrency(e.target.value)}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="USD">USD</option>
                        <option value="INR">INR</option>
                        <option value="EUR">EUR</option>
                        <option value="GBP">GBP</option>
                        <option value="USDT">USDT / Crypto</option>
                        <option value="BTC">BTC</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Payment Rail / Method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="Bank Wire">Bank Wire / SWIFT / ACH</option>
                        <option value="UPI Collect / Transfer">UPI Collect / Transfer</option>
                        <option value="Cryptocurrency Wallet">Cryptocurrency Wallet</option>
                        <option value="Gift Cards">Gift Card Codes</option>
                        <option value="Card Payment Link">Credit / Debit Card Link</option>
                        <option value="P2P App (Zelle/CashApp)">P2P App (Zelle / CashApp / PayPal)</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Account / UPI ID / Wallet / Card Link
                      </label>
                      <input
                        type="text"
                        value={payeeIdentifier}
                        onChange={(e) => setPayeeIdentifier(e.target.value)}
                        placeholder="verify@okaxis or IBAN / 0x..."
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Claimed Beneficiary Name
                      </label>
                      <input
                        type="text"
                        value={beneficiaryName}
                        onChange={(e) => setBeneficiaryName(e.target.value)}
                        placeholder="Escrow Holdings LLC"
                        className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={otpRequested}
                      onChange={(e) => setOtpRequested(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-cyan-400 focus:ring-cyan-500"
                    />
                    <span>Attacker requested an OTP, PIN, CVV, or remote access approval</span>
                  </label>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Payment Demand Context
                    </label>
                    <textarea
                      rows={3}
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                      placeholder="Explain why the payment was demanded (e.g., refundable fee, urgent invoice, customs fine)..."
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'file' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-dashed border-cyan-500/35 bg-slate-950/60 p-6 text-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.csv,.eml,.json"
                      onChange={handleFileSelected}
                      className="hidden"
                      id="evidence-file-upload"
                    />
                    <FileUp className="w-7 h-7 text-cyan-400 mx-auto mb-2" />
                    <label
                      htmlFor="evidence-file-upload"
                      className="inline-flex items-center gap-2 rounded-md bg-cyan-500/15 border border-cyan-400/40 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 cursor-pointer transition-colors"
                    >
                      Choose Screenshot or Evidence File
                    </label>
                    <p className="mt-2 text-xs text-slate-400">
                      PNG, JPEG, WEBP, PDF, EML, TXT, CSV, or JSON up to 6 MB. Screenshots are inspected directly by Gemini multimodal prompts.
                    </p>
                  </div>

                  {pendingFile && (
                    <div className="rounded-md border border-slate-700 bg-slate-950/80 p-3 flex items-start gap-3">
                      {pendingFile.fileBase64 && pendingFile.fileMimeType.startsWith('image/') ? (
                        <img
                          src={`data:${pendingFile.fileMimeType};base64,${pendingFile.fileBase64}`}
                          alt={pendingFile.fileName}
                          className="w-16 h-16 rounded object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-cyan-300" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-100 truncate">
                          {pendingFile.fileName}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                          {pendingFile.fileMimeType} · {(pendingFile.fileSizeBytes / 1024).toFixed(1)} KB
                        </p>
                        {pendingFile.fileTextPreview && (
                          <p className="mt-1.5 text-xs text-slate-300 line-clamp-2 font-mono">
                            {pendingFile.fileTextPreview}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="text-slate-400 hover:text-slate-200 p-1"
                        aria-label="Clear selected file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Artifact Context Notes
                    </label>
                    <input
                      type="text"
                      value={fileNotes}
                      onChange={(e) => setFileNotes(e.target.value)}
                      placeholder="e.g., Screenshot of fake banking login page or WhatsApp chat history"
                      className="w-full rounded-md border border-slate-700 bg-slate-950/75 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-800">
                {editingEvidenceId && (
                  <button
                    type="button"
                    onClick={resetComposerFields}
                    className="rounded-md border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveEvidence}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {editingEvidenceId ? 'Update Evidence Item' : 'Add Evidence to Investigation'}
                  </span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Evidence Queue & Submission Readiness */}
        <div className="xl:col-span-5 space-y-6">
          <section className="cyber-glass rounded-xl overflow-hidden">
            <div className="border-b border-cyan-500/20 px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Investigation Evidence Queue
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {evidenceList.length} {evidenceList.length === 1 ? 'artifact' : 'artifacts'} queued
                </p>
              </div>
              {evidenceList.length > 0 && !isAnalyzing && (
                <button
                  type="button"
                  onClick={() => {
                    setEvidenceList([]);
                    resetComposerFields();
                  }}
                  className="text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Clear All
                </button>
              )}
            </div>

            {evidenceList.length === 0 ? (
              <div className="p-8 text-center">
                <ShieldAlert className="w-8 h-8 text-cyan-400/50 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-200">
                  No evidence artifacts added yet
                </p>
                <p className="mt-1 text-xs text-slate-400 max-w-xs mx-auto">
                  Add SMS, WhatsApp messages, suspicious URLs, emails, call transcripts, payment requests, or screenshots, or load a synthetic demo scenario above.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/80">
                {evidenceList.map((item) => {
                  const tabMeta = COMPOSER_TABS.find(
                    (t) =>
                      t.evidenceType === item.type &&
                      (item.type !== 'sms_whatsapp' ||
                        (item.channel === 'WhatsApp' ? t.id === 'whatsapp' : t.id === 'sms'))
                  );
                  const Icon = tabMeta?.icon ?? FileText;
                  const isEditing = editingEvidenceId === item.id;
                  return (
                    <li
                      key={item.id}
                      className={`p-4 flex items-start gap-3 ${
                        isEditing ? 'bg-cyan-500/10' : ''
                      }`}
                    >
                      <div className="mt-0.5 rounded-md bg-slate-800/80 border border-slate-700 p-2 text-cyan-300 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono font-semibold text-cyan-300">
                            {item.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{tabMeta?.shortLabel ?? item.type}</span>
                          {item.channel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.channel}</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-medium text-slate-100 mt-0.5 truncate">
                          {item.label}
                        </p>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2 break-words">
                          {item.messageText ||
                            item.url ||
                            item.emailSubject ||
                            item.emailBody ||
                            item.transcriptText ||
                            (item.payeeIdentifier
                              ? `${item.paymentCurrency || ''} ${item.paymentAmount || ''} → ${item.payeeIdentifier}`
                              : '') ||
                            item.fileNotes ||
                            item.fileTextPreview ||
                            item.fileName}
                        </p>
                        {item.type === 'file' &&
                          item.fileBase64 &&
                          item.fileMimeType?.startsWith('image/') && (
                            <img
                              src={`data:${item.fileMimeType};base64,${item.fileBase64}`}
                              alt={item.label}
                              className="mt-2 h-20 w-auto rounded border border-slate-700 object-cover"
                            />
                          )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => handleEditEvidence(item)}
                          className="rounded p-1.5 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-300 disabled:opacity-40 transition-colors"
                          aria-label={`Edit ${item.label}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => handleRemoveEvidence(item.id)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40 transition-colors"
                          aria-label={`Remove ${item.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="border-t border-cyan-500/20 bg-slate-950/60 px-5 py-4">
              <div className="text-xs text-slate-300 space-y-1.5">
                <p className="font-semibold text-cyan-300">
                  3-Stage Orchestrated Gemini Engine
                </p>
                <p className="text-slate-400">
                  Executes 7 specialist Gemini prompts (`gemini-4-hydrogen`) across 3 stages—triage, correlation + attack reconstruction, and deterministic threat scoring—never fabricating external verifications.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunInvestigation}
                disabled={isAnalyzing || evidenceList.length === 0}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 shadow-[0_0_20px_-4px_rgba(34,211,238,0.45)] transition-colors"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running 7 Specialist Prompts...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Start Investigation ({evidenceList.length} artifacts)</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
