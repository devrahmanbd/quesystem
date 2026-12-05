/**
 * Product Discovery Question Engine (Track 2: Phase 7.3)
 *
 * Responsibilities:
 * - Proactively formulates contextual, creative qualification questions based on tenant services and customer intent.
 * - Tailors discovery to vertical niches (e.g. hair type for salons, skin goals for medspas, group size for studios, urgency for legal/consulting).
 * - Guides visitors smoothly into suitable booking appointments.
 */

export interface DiscoveryContext {
  companyName: string;
  categoryOrIndustry?: string;
  services: Array<{
    name: string;
    description?: string | null;
  }>;
  visitorMessageHistory?: string[];
}

export interface DiscoveryQuestion {
  id: string;
  focusArea: string;
  question: string;
  suggestedOptions: string[];
}

/**
 * Generates tailored discovery questions based on tenant services and active customer context.
 */
export function generateDiscoveryQuestions(ctx: DiscoveryContext): DiscoveryQuestion[] {
  const questions: DiscoveryQuestion[] = [];
  const serviceNames = ctx.services.map((s) => s.name.toLowerCase()).join(" ");

  // 1. Beauty, Hair & Wellness
  if (
    serviceNames.includes("hair") ||
    serviceNames.includes("salon") ||
    serviceNames.includes("cut") ||
    serviceNames.includes("color")
  ) {
    questions.push({
      id: "hair_goal",
      focusArea: "Styling Goals",
      question:
        "Are you looking for a routine maintenance trim, a dramatic restyle, or color treatment?",
      suggestedOptions: [
        "Maintenance Trim",
        "Fresh New Cut",
        "Color / Balayage",
        "Special Event Styling",
      ],
    });
  } else if (
    serviceNames.includes("facial") ||
    serviceNames.includes("skin") ||
    serviceNames.includes("massage") ||
    serviceNames.includes("spa")
  ) {
    questions.push({
      id: "skin_wellness_goal",
      focusArea: "Treatment Goals",
      question: "What is your primary focus for today's treatment?",
      suggestedOptions: [
        "Deep Hydration & Glow",
        "Stress & Tension Relief",
        "Anti-Aging / Firming",
        "Acne / Clarifying",
      ],
    });
  }

  // 2. Fitness, Studio & Group Sessions
  if (
    serviceNames.includes("pilates") ||
    serviceNames.includes("yoga") ||
    serviceNames.includes("fitness") ||
    serviceNames.includes("training")
  ) {
    questions.push({
      id: "fitness_experience",
      focusArea: "Experience Level",
      question: "What is your current fitness or experience level with this class?",
      suggestedOptions: ["First Time / Beginner", "Intermediate", "Advanced / Experienced"],
    });
  }

  // 3. Consultation, Legal, Financial & Coaching
  if (
    serviceNames.includes("consult") ||
    serviceNames.includes("advisory") ||
    serviceNames.includes("coaching") ||
    serviceNames.includes("audit")
  ) {
    questions.push({
      id: "consultation_urgency",
      focusArea: "Timeline & Priority",
      question: "What is your target timeline for solving this objective?",
      suggestedOptions: [
        "Urgent (Within 48 hours)",
        "Next 1-2 weeks",
        "Planning / Exploring options",
      ],
    });
  }

  // 4. Default Universal Discovery Question
  if (questions.length === 0) {
    const topServices = ctx.services.slice(0, 3).map((s) => s.name);
    questions.push({
      id: "general_intent",
      focusArea: "Service Selection",
      question: `Which of our popular offerings are you most interested in exploring today?`,
      suggestedOptions:
        topServices.length > 0
          ? topServices
          : ["Consultation", "General Appointment", "Custom Request"],
    });
  }

  return questions;
}
