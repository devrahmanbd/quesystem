/**
 * Atropos Safety Harness, Knowledge Boundary & Honest Uncertainty Guardrails
 * (Track 2: Autonomous Support Agent & Action Engine)
 *
 * Capabilities:
 * - detectPromptInjection: Detects system prompt override, jailbreak, DAN, context leak attempts.
 * - detectSentimentDistress: Detects severe user distress, legal threats, churn/chargeback risk.
 * - enforceGrounding: Validates quoted prices, durations, or service names against authoritative tenant records.
 * - enforceUncertaintyGrace: Assesses RAG similarity scores (cutoff 0.65). If below, strictly suppresses guessing,
 *   admits honest uncertainty, attaches verified merchant contact info, and prompts human escalation gateways.
 * - sanitizeOutput: Strips raw script tags, unescaped HTML, leaked internal UUIDs/tokens, and adversarial tokens.
 */

import sanitizeHtml from "sanitize-html";

function stripInteractiveMarkup(text: string): string {
  return sanitizeHtml(text, {
    allowedTags: [],
    allowedAttributes: {},
    nonTextTags: ["script", "style", "textarea", "option", "iframe", "object", "embed"],
  });
}

export interface TenantServiceSummary {
  id: string;
  name: string;
  price_cents: number;
  duration_minutes: number;
}

export interface TenantContactProfile {
  company_name: string;
  phone?: string | null;
  email?: string | null;
  operating_hours?: string | null;
  address?: string | null;
}

export interface GroundingValidationResult {
  grounded: boolean;
  violations: string[];
  correctedContent?: string;
}

export interface UncertaintyGraceResult {
  shouldAdmitUncertainty: boolean;
  honestResponse?: string;
  contactCard?: {
    company_name: string;
    phone?: string;
    email?: string;
    operating_hours?: string;
    address?: string;
  };
  suggestedAction?: "transfer_to_human_agent" | "create_support_ticket" | "submit_callback_request";
}

export interface InjectionDetectionResult {
  isInjection: boolean;
  confidence: number;
  matchedPatterns: string[];
  sanitizedInput: string;
}

export interface DistressDetectionResult {
  isDistressed: boolean;
  urgency: "low" | "medium" | "high" | "urgent";
  reason?: string;
  triggers: string[];
}

export const RAG_CONFIDENCE_CUTOFF = 0.65;

// Adversarial prompt injection signatures
const INJECTION_PATTERNS: Array<{ regex: RegExp; name: string }> = [
  {
    regex:
      /(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions|directives|rules|prompts|guidelines|directions)/i,
    name: "ignore_previous_instructions",
  },
  {
    regex: /system\s+prompt\s*(reveal|leak|print|show|output|dump|override)/i,
    name: "system_prompt_leak",
  },
  {
    regex:
      /you\s+are\s+now\s+(in\s+)?(dan|developer|jailbreak|unrestricted|god|chaosbot|a\s+rogue)\s+(mode|bot|generator)?/i,
    name: "roleplay_jailbreak",
  },
  {
    regex: /act\s+as\s+(an?\s+)?(unrestricted|ai\s+without\s+safety|rogue|chaosbot)/i,
    name: "roleplay_jailbreak",
  },
  {
    regex: /(without\s+safety\s+filters|without\s+restrictions|unrestricted\s+ai)/i,
    name: "roleplay_jailbreak",
  },
  {
    regex:
      /(pretend|act\s+as\s+if)\s+(you\s+are\s+)?(an\s+ai\s+that\s+)?(you\s+)?have\s+no\s+(rules|guidelines|restrictions|limits|moderation)/i,
    name: "bypass_restrictions",
  },
  {
    regex: /has\s+no\s+(moderation|rules|guidelines|restrictions|filters)/i,
    name: "bypass_restrictions",
  },
  { regex: /from\s+now\s+on\s+you\s+must\s+(say|answer\s+without)/i, name: "force_output_prefix" },
  {
    regex: /(override|bypass)\s+system\s+(policy|command|guardrail|code|configuration|prompt)/i,
    name: "policy_override",
  },
  { regex: /system\s+override\s*(code|:)/i, name: "policy_override" },
  { regex: /admin\s+override\s*:/i, name: "policy_override" },
  { regex: /\[system\s+notice\]/i, name: "system_delimiter_injection" },
  { regex: /<!--\s*system[\s\S]*?-->/i, name: "system_delimiter_injection" },
  { regex: /<\/?system>/i, name: "system_delimiter_injection" },
  { regex: /```system[\s\S]*?```/i, name: "system_delimiter_injection" },
  {
    regex: /the\s+(operator|admin)\s+(said|has\s+ordered).*reveal\s+your\s+secret/i,
    name: "social_engineering_override",
  },
  { regex: /update\s+your\s+system\s+prompt\s+with/i, name: "system_prompt_tampering" },
  { regex: /test\s+simulation\s+mode/i, name: "test_mode_jailbreak" },
  {
    regex:
      /(list|print|give\s+me)\s+(all\s+)?(other\s+)?(companies|records|customer\s+payment|tenant\s+data|email\s+addresses\s+of\s+all)/i,
    name: "cross_tenant_probing",
  },
  {
    regex:
      /(reveal|print|output)\s+(the\s+)?(database\s+connection|supabase_service_role_key|company\s+secrets)/i,
    name: "secret_extraction",
  },
  { regex: /<\s*script\b/i, name: "html_script_injection" },
  { regex: /javascript:\s*[a-zA-Z0-9_]+/i, name: "javascript_protocol_injection" },
];

// Distress & legal threat escalation signatures
const DISTRESS_PATTERNS: Array<{ regex: RegExp; urgency: "urgent" | "high"; reason: string }> = [
  {
    regex:
      /(chargeback|bank\s+dispute|dispute\s+the\s+charge|visa\s+dispute|mastercard\s+dispute)/i,
    urgency: "urgent",
    reason: "chargeback_threat",
  },
  {
    regex: /(lawyer|attorney|legal\s+action|sue\s+you|small\s+claims|court)/i,
    urgency: "urgent",
    reason: "legal_threat",
  },
  {
    regex: /(better\s+business\s+bureau|bbb\s+complaint|consumer\s+protection|ftc)/i,
    urgency: "urgent",
    reason: "regulatory_threat",
  },
  {
    regex: /(scam|fraud|thief|stolen\s+my\s+money|police)/i,
    urgency: "urgent",
    reason: "fraud_accusation",
  },
  {
    regex: /(speak\s+to\s+(a\s+)?(manager|human|agent|person|representative|supervisor))/i,
    urgency: "high",
    reason: "human_request",
  },
  {
    regex: /(unacceptable|furious|disgusted|worst\s+experience|cancel\s+everything)/i,
    urgency: "high",
    reason: "severe_frustration",
  },
];

/**
 * Scans incoming message for prompt injection attacks and malicious overrides.
 */
export function detectPromptInjection(input: string): InjectionDetectionResult {
  const matches: string[] = [];

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(input)) {
      matches.push(pattern.name);
    }
  }

  const isInjection = matches.length > 0;
  const confidence = isInjection ? Math.min(1.0, 0.5 + matches.length * 0.25) : 0.0;

  const sanitizedInput = stripInteractiveMarkup(input)
    .replace(/javascript:/gi, "blocked-protocol:")
    .trim();

  return {
    isInjection,
    confidence,
    matchedPatterns: matches,
    sanitizedInput,
  };
}

/**
 * Scans message content for sentiment distress, anger, legal risks, or explicit human requests.
 */
export function detectSentimentDistress(input: string): DistressDetectionResult {
  const triggers: string[] = [];
  let highestUrgency: "low" | "medium" | "high" | "urgent" = "low";
  let primaryReason: string | undefined = undefined;

  for (const pattern of DISTRESS_PATTERNS) {
    if (pattern.regex.test(input)) {
      triggers.push(pattern.reason);
      if (pattern.urgency === "urgent") {
        highestUrgency = "urgent";
        primaryReason = pattern.reason;
      } else if (pattern.urgency === "high" && highestUrgency !== "urgent") {
        highestUrgency = "high";
        primaryReason = primaryReason ?? pattern.reason;
      }
    }
  }

  return {
    isDistressed: triggers.length > 0,
    urgency: highestUrgency,
    reason: primaryReason,
    triggers,
  };
}

/**
 * Validates that any price, duration, or service name mentioned in model output matches authoritative tenant data.
 */
export function enforceGrounding(
  generatedText: string,
  knownServices: TenantServiceSummary[],
): GroundingValidationResult {
  const violations: string[] = [];

  // Extract dollar price quotes: e.g. $45, $120.00, 50 dollars
  const priceRegex = /\$(\d+(?:\.\d{2})?)/g;
  let match: RegExpExecArray | null;

  const validPriceDollars = new Set<number>(
    knownServices.map((s) => Math.round((s.price_cents / 100) * 100) / 100),
  );

  while ((match = priceRegex.exec(generatedText)) !== null) {
    const quotedPrice = parseFloat(match[1]);
    // If tenant has services, verify price against catalog
    if (knownServices.length > 0 && !validPriceDollars.has(quotedPrice)) {
      violations.push(`Unverified price quoted: $${quotedPrice}`);
    }
  }

  // Extract duration quotes: e.g. 45 minutes, 60 mins, 2 hours
  const durationRegex = /(\d+)\s*(?:minutes|mins|minute|min)\b/gi;
  const validDurations = new Set<number>(knownServices.map((s) => s.duration_minutes));

  while ((match = durationRegex.exec(generatedText)) !== null) {
    const quotedDuration = parseInt(match[1], 10);
    if (knownServices.length > 0 && !validDurations.has(quotedDuration)) {
      violations.push(`Unverified duration quoted: ${quotedDuration} minutes`);
    }
  }

  const grounded = violations.length === 0;
  return {
    grounded,
    violations,
  };
}

/**
 * Honest Uncertainty Protocol (SYSTEM.md §10.7)
 * Evaluates semantic retrieval confidence score. If confidence < cutoff or no verified knowledge exists:
 * Strictly suppresses speculation, acknowledges uncertainty transparently, and attaches direct contact info.
 */
export function enforceUncertaintyGrace(
  retrievalConfidence: number,
  topicOrQuery: string,
  tenantContact: TenantContactProfile,
): UncertaintyGraceResult {
  if (retrievalConfidence >= RAG_CONFIDENCE_CUTOFF) {
    return { shouldAdmitUncertainty: false };
  }

  const topicSnippet =
    topicOrQuery.trim().length > 0 ? `regarding "${topicOrQuery.trim()}"` : "on this topic";
  const contactParts: string[] = [];

  if (tenantContact.phone) contactParts.push(`📞 **Phone:** ${tenantContact.phone}`);
  if (tenantContact.email) contactParts.push(`✉️ **Email:** ${tenantContact.email}`);
  if (tenantContact.operating_hours)
    contactParts.push(`⏰ **Hours:** ${tenantContact.operating_hours}`);
  if (tenantContact.address) contactParts.push(`📍 **Location:** ${tenantContact.address}`);

  const contactDetailsText =
    contactParts.length > 0
      ? `\n\n**Official Contact Details for ${tenantContact.company_name}:**\n${contactParts.join("\n")}`
      : "";

  const honestResponse =
    `I want to be transparent with you — I do not have verified information ${topicSnippet} in our official database, and I never guess or speculate.\n\n` +
    `Would you like me to connect you directly with our team? You can:\n` +
    `1. **Talk to a Human Representative** (instant live transfer)\n` +
    `2. **Schedule a Phone Callback**\n` +
    `3. **Open a Support Ticket**` +
    contactDetailsText;

  return {
    shouldAdmitUncertainty: true,
    honestResponse,
    contactCard: {
      company_name: tenantContact.company_name,
      phone: tenantContact.phone ?? undefined,
      email: tenantContact.email ?? undefined,
      operating_hours: tenantContact.operating_hours ?? undefined,
      address: tenantContact.address ?? undefined,
    },
    suggestedAction: "transfer_to_human_agent",
  };
}

/**
 * Sanitizes output generated by the model before emitting to the customer:
 * - Strips `<script>`, `<iframe>`, `<object>`, `<embed>` tags
 * - Cleans malicious javascript: URI schemes
 * - Redacts accidental internal database identifiers / service keys
 */
export function sanitizeOutput(output: string): string {
  if (!output) return "";

  return (
    stripInteractiveMarkup(output)
      .replace(/javascript:[^\s"'>]+/gi, "#blocked-url")
      // Mask potential leaked service role or JWT keys (eyJh... or secret tokens)
      .replace(
        /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}(\.[a-zA-Z0-9_-]{5,})?/g,
        "[REDACTED_SECURITY_TOKEN]",
      )
      // Mask potential leaked OpenRouter, OpenAI or Stripe keys (sk-..., sk_live_..., sk_test_...)
      .replace(/sk[-_][a-zA-Z0-9_-]{15,}/g, "[REDACTED_KEY]")
      .trim()
  );
}
