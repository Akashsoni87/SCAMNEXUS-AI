import type { EvidenceItem } from '../../shared/investigationSchema';

export interface SampleScenario {
  id: string;
  name: string;
  description: string;
  caseTitle: string;
  caseNotes: string;
  evidence: EvidenceItem[];
}

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  {
    id: 'bank-kyc-smishing',
    name: 'Bank KYC Suspension & OTP Phish',
    description: 'SMS alert, lookalike verification URL, follow-up voice call transcript, and UPI payment demand.',
    caseTitle: 'Apex National Bank KYC Suspension Alert & Follow-up Call',
    caseNotes: 'Target received an urgent SMS followed within 15 minutes by a phone call requesting verification fee and OTP.',
    evidence: [
      {
        id: 'ev_1',
        type: 'sms_whatsapp',
        label: 'Urgent KYC Suspension SMS',
        createdAt: new Date().toISOString(),
        channel: 'SMS',
        senderPhoneOrHandle: '+91-98204-55192',
        recipientPhoneOrHandle: 'Victim Mobile',
        messageTimestamp: '2026-12-04 10:14',
        messageText:
          'URGENT: Your Apex National Bank account ending 4821 has been temporarily restricted due to pending PAN/KYC update. Complete verification within 2 hours to avoid permanent freeze: https://apexbank-kyc-verify.top/login?ref=8821',
      },
      {
        id: 'ev_2',
        type: 'url',
        label: 'KYC Verification Portal Link',
        createdAt: new Date().toISOString(),
        url: 'https://apexbank-kyc-verify.top/login?ref=8821',
        urlContext: 'Embedded directly inside the SMS alert from +91-98204-55192.',
      },
      {
        id: 'ev_3',
        type: 'call_transcript',
        label: 'Follow-up Impersonation Call',
        createdAt: new Date().toISOString(),
        callerNumber: '+91-98204-55192',
        claimedIdentity: 'Apex National Bank Fraud Compliance Desk',
        callDuration: '04m 18s',
        transcriptText:
          'Caller: Good morning, I am Rajesh Verma calling from Apex National Bank Compliance Desk. Your account is flagged for freeze at 12:30 PM. Did you receive our KYC link?\nTarget: Yes, I saw the text.\nCaller: To unblock immediately, open the portal, enter your customer ID, and confirm the Rs 10 refundable validation charge to our compliance handle verify.apexdesk@okaxis, then read me the 6-digit OTP you receive so we can whitelist your device.',
      },
      {
        id: 'ev_4',
        type: 'payment_request',
        label: 'Validation Transfer & OTP Demand',
        createdAt: new Date().toISOString(),
        paymentAmount: '10.00',
        paymentCurrency: 'INR',
        paymentMethod: 'UPI Collect / Transfer',
        payeeIdentifier: 'verify.apexdesk@okaxis',
        beneficiaryName: 'Apex Compliance Desk',
        otpRequested: true,
        paymentNotes: 'Caller claimed Rs 10 is refundable and insisted on reading back the 6-digit SMS OTP.',
      },
    ],
  },
  {
    id: 'bec-wire-fraud',
    name: 'Executive CEO Wire Fraud (BEC)',
    description: 'Spoofed executive email, WhatsApp urgency follow-up, and offshore invoice payment demand.',
    caseTitle: 'Impersonated CFO Urgent Vendor Settlement Request',
    caseNotes: 'Finance controller received an email from a lookalike domain followed by a WhatsApp message pressing for immediate wire before EOD.',
    evidence: [
      {
        id: 'ev_1',
        type: 'email',
        label: 'Urgent Acquisition Wire Email',
        createdAt: new Date().toISOString(),
        emailFrom: 'Marcus Vance <m.vance@northstar-holdings-corp.com>',
        emailReplyTo: 'marcus.vance.exec@gmail.com',
        emailTo: 'finance@northstarholdings.com',
        emailSubject: 'CONFIDENTIAL: Immediate Settlement Required Today - Project Helios',
        emailBody:
          'Hi Claire,\n\nI am tied up in a board briefing and cannot take calls. We must clear the retainer for our legal counsel today before 4:00 PM EST so the filing does not lapse. Please process a same-day wire of $48,500 to the updated escrow account below and email me the Fedwire confirmation.\n\nKeep this strictly confidential until the announcement.\n\nSent from my mobile\nMarcus Vance, CFO',
      },
      {
        id: 'ev_2',
        type: 'sms_whatsapp',
        label: 'WhatsApp Escalation from "CFO"',
        createdAt: new Date().toISOString(),
        channel: 'WhatsApp',
        senderPhoneOrHandle: '+1-646-555-0194',
        recipientPhoneOrHandle: 'Finance Controller',
        messageTimestamp: '2026-12-04 14:22',
        messageText:
          'Claire, did you get my email? Do not call the main office line—use the invoice details in the PDF or wire directly to Meridian Advisory Partners LLC. I need the wire receipt in 20 mins.',
      },
      {
        id: 'ev_3',
        type: 'payment_request',
        label: 'Escrow Wire Transfer Instruction',
        createdAt: new Date().toISOString(),
        paymentAmount: '48500',
        paymentCurrency: 'USD',
        paymentMethod: 'Domestic / International Wire',
        payeeIdentifier: 'ACCT-904811209 / Routing 021000021',
        beneficiaryName: 'Meridian Advisory Partners LLC',
        otpRequested: false,
        paymentNotes: 'Beneficiary bank account does not match usual vendor record; reply-to uses free Gmail address.',
      },
    ],
  },
  {
    id: 'courier-delivery-phish',
    name: 'Courier Redelivery & Card Harvest',
    description: 'Parcel hold SMS, shortener + lookalike domain URL, and fake customs duty confirmation email.',
    caseTitle: 'DHL Parcel Customs Clearance Fee Phishing Chain',
    caseNotes: 'Consumer received a text about a stalled international delivery with a tiny fee link.',
    evidence: [
      {
        id: 'ev_1',
        type: 'sms_whatsapp',
        label: 'Failed Delivery SMS Notice',
        createdAt: new Date().toISOString(),
        channel: 'SMS',
        senderPhoneOrHandle: '+44-7700-900412',
        recipientPhoneOrHandle: 'Customer Phone',
        messageTimestamp: '2026-12-04 08:40',
        messageText:
          'DHL Express: Your parcel #DHL994182 cannot be delivered due to unpaid customs duty ($2.99) and incomplete address. Update details within 12h or parcel returns to sender: https://dhl-express-clearance.click/track/994182',
      },
      {
        id: 'ev_2',
        type: 'url',
        label: 'Customs Duty Payment URL',
        createdAt: new Date().toISOString(),
        url: 'https://dhl-express-clearance.click/track/994182',
        urlContext: 'Requests full debit/credit card number, expiry, CVV, and billing address for $2.99 fee.',
      },
      {
        id: 'ev_3',
        type: 'email',
        label: 'Fake Customs Hold Confirmation',
        createdAt: new Date().toISOString(),
        emailFrom: 'DHL Clearance Support <support@dhl-express-clearance.click>',
        emailReplyTo: 'parcel-desk@mail-clearance.xyz',
        emailTo: 'victim@example.com',
        emailSubject: 'Action Required: Shipment #DHL994182 Pending Release',
        emailBody:
          'Dear Customer, your package is held at customs depot. Pay the $2.99 clearance charge using a Visa or Mastercard at our portal to schedule redelivery tomorrow.',
      },
    ],
  },
];
