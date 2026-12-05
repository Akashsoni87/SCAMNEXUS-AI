import type {
  CorrelationEdge,
  CorrelationGraph,
  CorrelationNode,
  CorrelationNodeType,
  EvidenceItem,
  InvestigationAnalysis,
  RelationshipLabel,
} from '../shared/investigationSchema.ts';

const URL_REGEX = /\bhttps?:\/\/[^\s<>"')\]}]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|in|uk|xyz|top|info|biz|app|online|site|club|live|vip|click|link|support|verify|secure|bank)(?:\/[^\s<>"')\]}]*)?/gi;
const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}\b/g;
const UPI_REGEX = /\b[a-zA-Z0-9._-]{2,}@(?:okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi|apl|fbl)\b/gi;

function normalizeKey(type: CorrelationNodeType, value: string): string {
  return `${type}:${value.trim().toLowerCase()}`;
}

function extractDomainFromUrl(rawUrl: string): string | null {
  try {
    const withProtocol = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

function cleanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  if (/^(19|20)\d{2}$/.test(digits)) return null;
  return raw.trim();
}

export function buildCorrelationGraph(
  evidenceList: EvidenceItem[],
  analysis: InvestigationAnalysis
): CorrelationGraph {
  const nodesMap = new Map<string, CorrelationNode>();
  const edgesMap = new Map<string, CorrelationEdge>();

  const ensureNode = (
    type: CorrelationNodeType,
    rawLabel: string,
    evidenceId?: string,
    sublabel?: string,
    riskFlagged = false
  ): string | null => {
    const label = rawLabel.trim();
    if (!label) return null;
    const id = normalizeKey(type, label);
    const existing = nodesMap.get(id);
    if (existing) {
      if (evidenceId && !existing.evidenceIds.includes(evidenceId)) {
        existing.evidenceIds.push(evidenceId);
      }
      if (riskFlagged) existing.riskFlagged = true;
      if (sublabel && !existing.sublabel) existing.sublabel = sublabel;
      return id;
    }
    nodesMap.set(id, {
      id,
      type,
      label,
      sublabel,
      evidenceIds: evidenceId ? [evidenceId] : [],
      riskFlagged,
    });
    return id;
  };

  const ensureEdge = (
    source: string | null,
    target: string | null,
    relation: string,
    relationshipType: RelationshipLabel,
    explanation: string,
    evidenceId?: string
  ) => {
    if (!source || !target || source === target) return;
    const key = `${source}->${target}:${relation}`;
    const existing = edgesMap.get(key);
    if (existing) {
      if (evidenceId && !existing.evidenceIds.includes(evidenceId)) {
        existing.evidenceIds.push(evidenceId);
      }
      if (relationshipType === 'Observed' && existing.relationshipType === 'AI-inferred') {
        existing.relationshipType = 'Observed';
      }
      if (!existing.explanation && explanation) {
        existing.explanation = explanation;
      }
      return;
    }
    edgesMap.set(key, {
      id: key,
      source,
      target,
      relation,
      relationshipType,
      explanation,
      evidenceIds: evidenceId ? [evidenceId] : [],
    });
  };

  const evidenceNodeIds = new Map<string, string>();

  // 1. Deterministic "Observed" extraction directly from submitted artifacts
  for (const ev of evidenceList) {
    const evNodeId = ensureNode(
      'message',
      ev.label,
      ev.id,
      ev.type.replace('_', ' ').toUpperCase(),
      false
    );
    if (evNodeId) {
      evidenceNodeIds.set(ev.id, evNodeId);
    }

    const textBlobParts: string[] = [];

    if (ev.type === 'sms_whatsapp') {
      if (ev.senderPhoneOrHandle) {
        const phoneNode = ensureNode('phone', ev.senderPhoneOrHandle, ev.id, ev.channel || 'Sender', true);
        ensureEdge(
          phoneNode,
          evNodeId,
          'SENT_MESSAGE',
          'Observed',
          `Sender field on ${ev.channel || 'message'} artifact [${ev.id}] explicitly lists ${ev.senderPhoneOrHandle}.`,
          ev.id
        );
      }
      if (ev.messageText) textBlobParts.push(ev.messageText);
    }

    if (ev.type === 'url' && ev.url) {
      const urlNode = ensureNode('url', ev.url, ev.id, 'Submitted URL', true);
      ensureEdge(
        evNodeId,
        urlNode,
        'CONTAINS_URL',
        'Observed',
        `URL artifact [${ev.id}] directly submits ${ev.url}.`,
        ev.id
      );
      const domain = extractDomainFromUrl(ev.url);
      if (domain) {
        const domainNode = ensureNode('domain', domain, ev.id, 'Extracted Domain', true);
        ensureEdge(
          urlNode,
          domainNode,
          'HOSTED_ON_DOMAIN',
          'Observed',
          `Syntactic URL parsing extracts hostname ${domain} from ${ev.url}.`,
          ev.id
        );
      }
      if (ev.urlContext) textBlobParts.push(ev.urlContext);
    }

    if (ev.type === 'email') {
      if (ev.emailFrom) {
        const emailMatches = ev.emailFrom.match(EMAIL_REGEX);
        if (emailMatches) {
          for (const addr of emailMatches) {
            const emailNode = ensureNode('email', addr, ev.id, 'Sender Email', true);
            ensureEdge(
              emailNode,
              evNodeId,
              'SENT_EMAIL',
              'Observed',
              `Email From header in [${ev.id}] specifies sender address ${addr}.`,
              ev.id
            );
            const domain = addr.split('@')[1]?.toLowerCase();
            if (domain) {
              const domNode = ensureNode('domain', domain, ev.id, 'Email Domain', false);
              ensureEdge(
                emailNode,
                domNode,
                'USES_DOMAIN',
                'Observed',
                `Sender address ${addr} uses mail domain ${domain}.`,
                ev.id
              );
            }
          }
        }
      }
      if (ev.emailReplyTo) {
        const replyMatches = ev.emailReplyTo.match(EMAIL_REGEX);
        if (replyMatches) {
          for (const addr of replyMatches) {
            const emailNode = ensureNode('email', addr, ev.id, 'Reply-To Address', true);
            ensureEdge(
              evNodeId,
              emailNode,
              'REPLIES_TO',
              'Observed',
              `Reply-To header in [${ev.id}] directs replies to ${addr}.`,
              ev.id
            );
          }
        }
      }
      if (ev.emailSubject) textBlobParts.push(ev.emailSubject);
      if (ev.emailBody) textBlobParts.push(ev.emailBody);
    }

    if (ev.type === 'call_transcript') {
      if (ev.callerNumber) {
        const phoneNode = ensureNode('phone', ev.callerNumber, ev.id, 'Caller Line', true);
        ensureEdge(
          phoneNode,
          evNodeId,
          'INITIATED_CALL',
          'Observed',
          `Call transcript [${ev.id}] logs incoming caller line ${ev.callerNumber}.`,
          ev.id
        );
      }
      if (ev.claimedIdentity) {
        const orgNode = ensureNode('organization', ev.claimedIdentity, ev.id, 'Claimed Identity', true);
        ensureEdge(
          evNodeId,
          orgNode,
          'CLAIMS_IDENTITY',
          'Observed',
          `Call transcript [${ev.id}] explicitly records caller claiming to represent ${ev.claimedIdentity}.`,
          ev.id
        );
      }
      if (ev.transcriptText) textBlobParts.push(ev.transcriptText);
    }

    if (ev.type === 'payment_request') {
      if (ev.payeeIdentifier) {
        const payNode = ensureNode(
          'payment',
          ev.payeeIdentifier,
          ev.id,
          `${ev.paymentMethod || 'Payment'} ${ev.paymentAmount ? `· ${ev.paymentCurrency || ''} ${ev.paymentAmount}` : ''}`.trim(),
          true
        );
        ensureEdge(
          evNodeId,
          payNode,
          'REQUESTS_PAYMENT',
          'Observed',
          `Payment request [${ev.id}] specifies destination identifier ${ev.payeeIdentifier}.`,
          ev.id
        );
      }
      if (ev.beneficiaryName) {
        const orgNode = ensureNode('organization', ev.beneficiaryName, ev.id, 'Payee / Beneficiary', true);
        ensureEdge(
          evNodeId,
          orgNode,
          'NAMES_BENEFICIARY',
          'Observed',
          `Payment request [${ev.id}] lists beneficiary name ${ev.beneficiaryName}.`,
          ev.id
        );
      }
      if (ev.paymentNotes) textBlobParts.push(ev.paymentNotes);
    }

    if (ev.type === 'file') {
      if (ev.fileTextPreview) textBlobParts.push(ev.fileTextPreview);
      if (ev.fileNotes) textBlobParts.push(ev.fileNotes);
    }

    const fullText = textBlobParts.join('\n');
    if (fullText) {
      const urls = fullText.match(URL_REGEX) || [];
      for (const u of urls) {
        const urlNode = ensureNode('url', u, ev.id, 'Embedded URL', true);
        ensureEdge(
          evNodeId,
          urlNode,
          'MENTIONS_URL',
          'Observed',
          `Text of [${ev.id}] directly embeds URL ${u}.`,
          ev.id
        );
        const domain = extractDomainFromUrl(u);
        if (domain) {
          const domNode = ensureNode('domain', domain, ev.id, 'Domain', true);
          ensureEdge(
            urlNode,
            domNode,
            'HOSTED_ON_DOMAIN',
            'Observed',
            `Syntactic URL parsing extracts domain ${domain} from ${u}.`,
            ev.id
          );
        }
      }

      const emails = fullText.match(EMAIL_REGEX) || [];
      for (const em of emails) {
        if (UPI_REGEX.test(em)) {
          UPI_REGEX.lastIndex = 0;
          continue;
        }
        const emailNode = ensureNode('email', em, ev.id, 'Referenced Email', false);
        ensureEdge(
          evNodeId,
          emailNode,
          'MENTIONS_EMAIL',
          'Observed',
          `Text of [${ev.id}] directly references email ${em}.`,
          ev.id
        );
      }

      const upis = fullText.match(UPI_REGEX) || [];
      for (const upi of upis) {
        const payNode = ensureNode('payment', upi, ev.id, 'UPI Handle', true);
        ensureEdge(
          evNodeId,
          payNode,
          'REFERENCES_UPI',
          'Observed',
          `Text of [${ev.id}] directly specifies UPI handle ${upi}.`,
          ev.id
        );
      }

      const phones = fullText.match(PHONE_REGEX) || [];
      for (const ph of phones) {
        const cleaned = cleanPhone(ph);
        if (cleaned) {
          const phoneNode = ensureNode('phone', cleaned, ev.id, 'Referenced Number', false);
          ensureEdge(
            evNodeId,
            phoneNode,
            'MENTIONS_PHONE',
            'Observed',
            `Text of [${ev.id}] includes phone sequence ${cleaned}.`,
            ev.id
          );
        }
      }
    }
  }

  // 2. AI-inferred enrichment from Gemini correlation agent
  for (const ph of analysis.extractedEntities.phoneNumbers) {
    const phoneNode = ensureNode('phone', ph.value, undefined, ph.role, true);
    for (const evId of ph.sourceEvidenceIds) {
      const evNode = evidenceNodeIds.get(evId) || null;
      if (phoneNode) {
        const existing = nodesMap.get(phoneNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
      }
      ensureEdge(
        evNode,
        phoneNode,
        'EXTRACTED_PHONE',
        'AI-inferred',
        `AI entity extraction linked phone ${ph.value} (${ph.role}) to artifact [${evId}].`,
        evId
      );
    }
  }

  for (const item of analysis.extractedEntities.urlsAndDomains) {
    const urlNode = item.url ? ensureNode('url', item.url, undefined, 'Analyzed URL', true) : null;
    const domainNode = item.domain ? ensureNode('domain', item.domain, undefined, 'Domain', true) : null;
    if (urlNode && domainNode) {
      ensureEdge(
        urlNode,
        domainNode,
        'RESOLVES_TO_DOMAIN',
        'Observed',
        `Domain ${item.domain} extracted from URL ${item.url}.`
      );
    }
    for (const evId of item.sourceEvidenceIds) {
      const evNode = evidenceNodeIds.get(evId) || null;
      if (urlNode) {
        const existing = nodesMap.get(urlNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
        ensureEdge(
          evNode,
          urlNode,
          'LINKS_URL',
          'AI-inferred',
          `AI correlation identified URL ${item.url} within [${evId}].`,
          evId
        );
      } else if (domainNode) {
        const existing = nodesMap.get(domainNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
        ensureEdge(
          evNode,
          domainNode,
          'LINKS_DOMAIN',
          'AI-inferred',
          `AI correlation associated domain ${item.domain} with [${evId}].`,
          evId
        );
      }
    }
  }

  for (const org of analysis.extractedEntities.claimedOrganizations) {
    const orgNode = ensureNode(
      'organization',
      org.name,
      undefined,
      org.impersonated ? 'Impersonated Brand' : 'Referenced Org',
      org.impersonated
    );
    for (const evId of org.sourceEvidenceIds) {
      const evNode = evidenceNodeIds.get(evId) || null;
      if (orgNode) {
        const existing = nodesMap.get(orgNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
      }
      ensureEdge(
        evNode,
        orgNode,
        org.impersonated ? 'IMPERSONATES_ORG' : 'MENTIONS_ORG',
        'AI-inferred',
        `AI identity analysis inferred ${org.impersonated ? 'impersonation of' : 'reference to'} "${org.name}" in [${evId}].`,
        evId
      );
    }
  }

  for (const pay of analysis.extractedEntities.paymentDetails) {
    const payNode = ensureNode(
      'payment',
      pay.identifier,
      undefined,
      `${pay.rail}${pay.beneficiary ? ` · ${pay.beneficiary}` : ''}`,
      true
    );
    for (const evId of pay.sourceEvidenceIds) {
      const evNode = evidenceNodeIds.get(evId) || null;
      if (payNode) {
        const existing = nodesMap.get(payNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
      }
      ensureEdge(
        evNode,
        payNode,
        'DIRECTS_PAYMENT_TO',
        'AI-inferred',
        `AI financial analysis linked payment target ${pay.identifier} (${pay.rail}) to [${evId}].`,
        evId
      );
    }
  }

  for (const em of analysis.extractedEntities.emailAddresses) {
    const emailNode = ensureNode('email', em.address, undefined, em.role, true);
    for (const evId of em.sourceEvidenceIds) {
      const evNode = evidenceNodeIds.get(evId) || null;
      if (emailNode) {
        const existing = nodesMap.get(emailNode);
        if (existing && !existing.evidenceIds.includes(evId)) existing.evidenceIds.push(evId);
      }
      ensureEdge(
        evNode,
        emailNode,
        'EXTRACTED_EMAIL',
        'AI-inferred',
        `AI entity extraction associated email ${em.address} (${em.role}) with [${evId}].`,
        evId
      );
    }
  }

  // 3. Cross-evidence AI-inferred connections
  for (const link of analysis.evidenceCorrelation.crossEvidenceLinks) {
    const srcNode = evidenceNodeIds.get(link.sourceEvidenceId) || null;
    const tgtNode = evidenceNodeIds.get(link.targetEvidenceId) || null;
    ensureEdge(
      srcNode,
      tgtNode,
      link.connectionType.toUpperCase().replace(/\s+/g, '_'),
      'AI-inferred',
      link.explanation,
      link.sourceEvidenceId
    );
  }

  const nodes = Array.from(nodesMap.values());
  const edges = Array.from(edgesMap.values());
  const sharedEntitiesCount = nodes.filter(
    (n) => n.type !== 'message' && n.evidenceIds.length > 1
  ).length;
  const observedLinksCount = edges.filter((e) => e.relationshipType === 'Observed').length;
  const inferredLinksCount = edges.filter((e) => e.relationshipType === 'AI-inferred').length;
  const verifiedLinksCount = edges.filter(
    (e) => e.relationshipType === 'Independently verified'
  ).length;

  return {
    nodes,
    edges,
    summary: {
      totalEntities: nodes.length,
      totalLinks: edges.length,
      sharedEntitiesCount,
      observedLinksCount,
      inferredLinksCount,
      verifiedLinksCount,
    },
  };
}
