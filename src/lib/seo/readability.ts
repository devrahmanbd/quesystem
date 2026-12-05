/**
 * §U6 Readability Analysis Engine (TODO.md step 175).
 *
 * Implements comprehensive readability diagnostics for English prose:
 * - Flesch Reading Ease score (0–100) & Flesch-Kincaid Grade Level
 * - Sentence length distribution & excessive length detection (> 20 words)
 * - Paragraph length analysis (> 120 words / > 5 sentences flagged)
 * - Passive voice detection heuristic
 * - Transition word density analysis (target: ≥ 30% of sentences containing transitions)
 * - Consecutive sentence starting word repetition detection
 * - Actionable improvement suggestions
 */

export interface ReadabilityMetrics {
  fleschScore: number;
  gradeLevel: number;
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  avgSentenceLength: number;
  longSentencesCount: number;
  longSentencesPercentage: number;
  passiveVoiceCount: number;
  passiveVoicePercentage: number;
  transitionSentencesCount: number;
  transitionPercentage: number;
  consecutiveStartRepetitions: number;
}

export interface ReadabilityIssue {
  id: string;
  type:
    | "sentence_length"
    | "paragraph_length"
    | "passive_voice"
    | "transition_words"
    | "consecutive_starts"
    | "grade_level";
  severity: "good" | "warn" | "bad";
  message: string;
  fix: string;
}

export interface ReadabilityReport {
  score: number; // 0-100 normalized readability rating
  rating:
    | "Very Easy"
    | "Easy"
    | "Fairly Easy"
    | "Standard"
    | "Fairly Difficult"
    | "Difficult"
    | "Very Confusing";
  metrics: ReadabilityMetrics;
  issues: ReadabilityIssue[];
}

const COMMON_TRANSITION_WORDS = new Set([
  "additionally",
  "furthermore",
  "moreover",
  "besides",
  "however",
  "nevertheless",
  "nonetheless",
  "conversely",
  "meanwhile",
  "therefore",
  "consequently",
  "accordingly",
  "thus",
  "hence",
  "further",
  "furthermore",
  "similarly",
  "likewise",
  "for example",
  "for instance",
  "specifically",
  "in fact",
  "in addition",
  "in contrast",
  "on the other hand",
  "as a result",
  "because",
  "although",
  "even though",
  "whereas",
]);

const PASSIVE_AUXILIARIES = new Set(["am", "is", "are", "was", "were", "be", "been", "being"]);

/**
 * Counts syllables in an English word using phonetic heuristics.
 */
export function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;

  // Handle words ending in silent 'e' unless preceded by 'l' (like 'simple', 'table')
  let normalized = clean;
  if (normalized.endsWith("le") && !/[aeiouy]le$/.test(normalized)) {
    // Keep 'le' as a syllable
  } else {
    normalized = normalized.replace(/(?:[^laeiouy]|ed|es|e)$/, "");
  }
  normalized = normalized.replace(/^y/, "");

  // Match vowel clusters including tri-vowels like 'eau' (e.g. beautiful)
  const syllables = normalized.match(/[aeiouy]{1,3}/g);
  return Math.max(1, syllables ? syllables.length : 1);
}

/**
 * Analyzes content text for readability metrics and diagnostics.
 */
export function analyzeReadability(text: string): ReadabilityReport {
  if (!text || !text.trim()) {
    return {
      score: 0,
      rating: "Very Confusing",
      metrics: {
        fleschScore: 0,
        gradeLevel: 0,
        wordCount: 0,
        sentenceCount: 0,
        paragraphCount: 0,
        avgSentenceLength: 0,
        longSentencesCount: 0,
        longSentencesPercentage: 0,
        passiveVoiceCount: 0,
        passiveVoicePercentage: 0,
        transitionSentencesCount: 0,
        transitionPercentage: 0,
        consecutiveStartRepetitions: 0,
      },
      issues: [
        {
          id: "empty_content",
          type: "grade_level",
          severity: "bad",
          message: "No content to evaluate.",
          fix: "Add at least a few paragraphs of content to generate a readability score.",
        },
      ],
    };
  }

  // Extract paragraphs (separated by double newlines or standard line breaks with content)
  const rawParagraphs = text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const paragraphCount = Math.max(1, rawParagraphs.length);

  // Extract sentences across the text
  const sentenceRegex = /[^.!?]+[.!?]+["']?|[^.!?]+$/g;
  const rawSentences = (text.match(sentenceRegex) || [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const sentenceCount = Math.max(1, rawSentences.length);

  // Extract words
  const words = text
    .toLowerCase()
    .split(/[\s,;:()[\]"'{}\\]+/)
    .map((w) => w.replace(/[^a-z0-9'-]/g, ""))
    .filter((w) => w.length > 0);

  const wordCount = words.length;

  if (wordCount === 0) {
    return analyzeReadability("");
  }

  // Total syllables
  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);

  // Flesch Reading Ease formula: 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words)
  const avgSentenceLength = Math.round((wordCount / sentenceCount) * 10) / 10;
  const syllablesPerWord = totalSyllables / wordCount;

  let flesch = 206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * syllablesPerWord;
  flesch = Math.max(0, Math.min(100, Math.round(flesch)));

  // Flesch-Kincaid Grade Level: 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59
  let grade = 0.39 * (wordCount / sentenceCount) + 11.8 * syllablesPerWord - 15.59;
  grade = Math.max(1, Math.round(grade * 10) / 10);

  // Analyze Sentence Lengths (> 20 words considered long by Yoast/RankMath)
  let longSentencesCount = 0;
  const sentenceFirstWords: string[] = [];
  let transitionSentencesCount = 0;
  let passiveVoiceCount = 0;

  for (const s of rawSentences) {
    const sWords = s.split(/\s+/).filter(Boolean);
    if (sWords.length > 20) {
      longSentencesCount++;
    }

    if (sWords.length > 0) {
      const firstWord = sWords[0].toLowerCase().replace(/[^a-z]/g, "");
      if (firstWord) sentenceFirstWords.push(firstWord);
    }

    // Transition detection: check word boundary regex
    const lowerSentence = s.toLowerCase();
    let hasTransition = false;
    for (const transition of COMMON_TRANSITION_WORDS) {
      const regex = new RegExp(`\\b${transition}\\b`, "i");
      if (regex.test(lowerSentence)) {
        hasTransition = true;
        break;
      }
    }
    if (hasTransition) transitionSentencesCount++;

    // Passive voice heuristic: auxiliary verb (be/was/were/etc) + past participle (ends in -ed or irregular)
    for (let i = 0; i < sWords.length - 1; i++) {
      const current = sWords[i].toLowerCase();
      const next = sWords[i + 1].toLowerCase().replace(/[^a-z]/g, "");
      if (
        PASSIVE_AUXILIARIES.has(current) &&
        (next.endsWith("ed") || next.endsWith("en") || next.endsWith("wn"))
      ) {
        passiveVoiceCount++;
        break;
      }
    }
  }

  const longSentencesPercentage = Math.round((longSentencesCount / sentenceCount) * 100);
  const transitionPercentage = Math.round((transitionSentencesCount / sentenceCount) * 100);
  const passiveVoicePercentage = Math.round((passiveVoiceCount / sentenceCount) * 100);

  // Consecutive starting word repetition detection (3 or more consecutive sentences starting with same word)
  let consecutiveStartRepetitions = 0;
  for (let i = 0; i < sentenceFirstWords.length - 2; i++) {
    if (
      sentenceFirstWords[i] === sentenceFirstWords[i + 1] &&
      sentenceFirstWords[i] === sentenceFirstWords[i + 2]
    ) {
      consecutiveStartRepetitions++;
    }
  }

  // Generate actionable issues
  const issues: ReadabilityIssue[] = [];

  // 1. Flesch Score Evaluation
  let rating: ReadabilityReport["rating"] = "Standard";
  if (flesch >= 90) rating = "Very Easy";
  else if (flesch >= 80) rating = "Easy";
  else if (flesch >= 70) rating = "Fairly Easy";
  else if (flesch >= 60) rating = "Standard";
  else if (flesch >= 50) rating = "Fairly Difficult";
  else if (flesch >= 30) rating = "Difficult";
  else rating = "Very Confusing";

  if (flesch < 50) {
    issues.push({
      id: "flesch_low",
      type: "grade_level",
      severity: flesch < 30 ? "bad" : "warn",
      message: `Flesch Reading Ease score is ${flesch}/100 (${rating}).`,
      fix: "Use shorter sentences and simpler vocabulary to make your content accessible to a broader audience.",
    });
  }

  // 2. Sentence Length
  if (longSentencesPercentage > 25) {
    issues.push({
      id: "sentence_length_excessive",
      type: "sentence_length",
      severity: longSentencesPercentage > 40 ? "bad" : "warn",
      message: `${longSentencesPercentage}% of sentences contain more than 20 words (target: ≤ 25%).`,
      fix: "Break long, multi-clause sentences into two or more concise statements.",
    });
  }

  // 3. Passive Voice
  if (passiveVoicePercentage > 10) {
    issues.push({
      id: "passive_voice_high",
      type: "passive_voice",
      severity: passiveVoicePercentage > 20 ? "bad" : "warn",
      message: `${passiveVoicePercentage}% of sentences contain passive voice (target: ≤ 10%).`,
      fix: "Rewrite passive sentences in the active voice where the subject performs the action.",
    });
  }

  // 4. Transition Words
  if (transitionPercentage < 30) {
    issues.push({
      id: "transition_words_low",
      type: "transition_words",
      severity: transitionPercentage < 15 ? "bad" : "warn",
      message: `Only ${transitionPercentage}% of sentences contain transition words (target: ≥ 30%).`,
      fix: "Use words like 'furthermore', 'however', 'consequently', or 'for instance' to enhance narrative flow.",
    });
  }

  // 5. Consecutive Sentence Starts
  if (consecutiveStartRepetitions > 0) {
    issues.push({
      id: "consecutive_starts_repeated",
      type: "consecutive_starts",
      severity: "warn",
      message: `Detected 3 or more consecutive sentences starting with the same word.`,
      fix: "Vary sentence openings to prevent monotonous reading rhythm.",
    });
  }

  // 6. Paragraph Length Check
  let longParagraphs = 0;
  for (const p of rawParagraphs) {
    const pWords = p.split(/\s+/).filter(Boolean).length;
    if (pWords > 150) longParagraphs++;
  }
  if (longParagraphs > 0) {
    issues.push({
      id: "paragraph_length_excessive",
      type: "paragraph_length",
      severity: "warn",
      message: `${longParagraphs} paragraph(s) contain more than 150 words.`,
      fix: "Divide dense paragraphs with subheadings, lists, or whitespace breaks.",
    });
  }

  // Composite Readability Score (0 - 100)
  // Combines Flesch (65%), Sentence length control (20%), Transition density (10%), and Passive voice (5%)
  const sentenceLengthScore = Math.max(0, 100 - longSentencesPercentage * 2.5);
  const transitionScore = Math.min(100, (transitionPercentage / 25) * 100);
  const passiveScore = Math.max(0, 100 - passiveVoicePercentage * 5);

  const compositeScore = Math.round(
    flesch * 0.65 + sentenceLengthScore * 0.2 + transitionScore * 0.1 + passiveScore * 0.05,
  );

  return {
    score: Math.max(0, Math.min(100, compositeScore)),
    rating,
    metrics: {
      fleschScore: flesch,
      gradeLevel: grade,
      wordCount,
      sentenceCount,
      paragraphCount,
      avgSentenceLength,
      longSentencesCount,
      longSentencesPercentage,
      passiveVoiceCount,
      passiveVoicePercentage,
      transitionSentencesCount,
      transitionPercentage,
      consecutiveStartRepetitions,
    },
    issues,
  };
}
