const KNOWN_ABBREVIATIONS: [RegExp, string][] = [
  [/computer\s*(?:science|eng)|\bcse\b|\bcs\s*&\s*e\b/i, "CSE"],
  [/information\s*tech|\bit\b/i, "IT"],
  [/electronics?\s*(?:&|and)?\s*comm|\bece\b|\be\s*&\s*c\b/i, "ECE"],
  [/electrical|\bee\b/i, "EE"],
  [/mechanical|\bme\b/i, "ME"],
  [/civil|\bce\b/i, "CE"],
  [/d\.?\s*pharm|diploma\s+in\s+pharmacy|pharmacy/i, "DPH"],
  [/automobile|\bauto\b/i, "AUTO"],
  [/chemical|\bche\b/i, "CHE"],
  [/architect/i, "ARCH"],
  [/instrumentation|\bie\b/i, "IE"],
  [/textile/i, "TXE"],
  [/artificial\s*intelligence|\bai\s*&\s*ml\b|\baiml\b/i, "AIML"],
  [/robotics/i, "ROBO"],
  [/mechatronics/i, "MTR"],
  [/biotech/i, "BT"],
  [/food\s*tech/i, "FT"],
  [/hotel\s*management|\bhmct\b/i, "HMCT"],
  [/fashion/i, "FD"],
  [/applied\s*science|\bas\b/i, "AS"],
  [/modern\s*office|\bmop\b/i, "MOP"],
];

const ROMAN_MAP: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
};

const STOP_WORDS = new Set([
  "in",
  "of",
  "and",
  "the",
  "for",
  "with",
  "diploma",
  "degree",
  "bachelor",
  "master",
  "sem",
  "semester",
  "year",
  "yr",
  "th",
  "st",
  "nd",
  "rd",
  "scheme",
  "onwards",
  "onward",
  "batch",
  "wef",
  "old",
  "new",
  "rev",
  "revised",
  "legacy",
  "nsqf",
  "nep",
  "cbcs",
  "aicte",
]);

const SCHEME_NOISE_WORDS = new Set([
  "of",
  "in",
  "on",
  "to",
  "by",
  "as",
  "or",
  "at",
  "is",
  "no",
  "for",
  "the",
  "and",
  "old",
  "new",
  "rev",
  "revised",
  "legacy",
  "sem",
  "semester",
  "year",
  "yr",
  "batch",
  "onwards",
  "onward",
  "nsqf",
  "nep",
  "cbcs",
  "aicte",
]);

function extractSchemeToken(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return "";

  const parts: string[] = [];
  const pushUnique = (token: string) => {
    const upper = token.toUpperCase();
    if (upper && !parts.includes(upper)) parts.push(upper);
  };

  // 1. Named curriculum framework (e.g. NSQF, NEP 2020, CBCS, AICTE)
  const fwMatch = cleaned.match(
    /\b(nsqf|nep|cbcs|aicte)(?:[\s\-/]*(20\d{2}|19\d{2}))?\b/i
  );
  if (fwMatch) {
    pushUnique(fwMatch[1]);
    if (fwMatch[2]) pushUnique(fwMatch[2]);
  }

  // 2. Explicit 4-digit scheme / effective year (e.g. 2026 Onwards, Scheme 2022, 2023-24)
  const yearMatch = cleaned.match(/\b(20\d{2}|19\d{2})\b/);
  let matchedRevShort = false;
  if (yearMatch) {
    pushUnique(yearMatch[1]);
  } else {
    // 3. Short revision/scheme code (e.g. R-23, R23, C-21, Rev-23, I-Scheme, K-Scheme, Scheme-B)
    const revShortMatch = cleaned.match(/\brev(?:ised)?[\s.\-:]*([12]\d)\b/i);
    const revYearMatch = cleaned.match(/\b([rc])[\s\-]?([12]\d)\b/i);
    if (revShortMatch) {
      matchedRevShort = true;
      pushUnique(`R${revShortMatch[1]}`);
    } else if (revYearMatch) {
      pushUnique(`${revYearMatch[1]}${revYearMatch[2]}`);
    } else {
      const prefixSchemeMatch = cleaned.match(/\b([b-z])[\s\-]+scheme\b/i);
      const suffixSchemeMatch = cleaned.match(
        /\bscheme[\s\-:]+([a-z0-9]{1,6})\b/i
      );
      if (prefixSchemeMatch) {
        pushUnique(prefixSchemeMatch[1]);
      } else if (
        suffixSchemeMatch &&
        !SCHEME_NOISE_WORDS.has(suffixSchemeMatch[1].toLowerCase())
      ) {
        pushUnique(suffixSchemeMatch[1]);
      }
    }
  }

  // 4. Revision / edition qualifier (e.g. Old Scheme, New Scheme, Revised, Legacy)
  if (/\bold(?:\s+scheme)?\b/i.test(cleaned)) pushUnique("OLD");
  else if (/\bnew(?:\s+scheme)?\b/i.test(cleaned)) pushUnique("NEW");
  else if (
    !matchedRevShort &&
    /\b(?:rev|revised)(?:\.|\s+scheme)?\b/i.test(cleaned)
  ) {
    pushUnique("REV");
  } else if (/\blegacy(?:\s+scheme)?\b/i.test(cleaned)) pushUnique("LEG");

  return parts.join("-");
}

function extractTermToken(text: string): string {
  const lower = text.toLowerCase();

  const yearMatch = lower.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:year|yr)\b/);
  if (yearMatch) return `${yearMatch[1]}Y`;

  const semNumMatch = lower.match(
    /\b(?:sem(?:ester)?\s*[.\-:]?\s*(\d{1,2})|(\d{1,2})\s*(?:st|nd|rd|th)?\s*sem(?:ester)?)\b/
  );
  if (semNumMatch) return semNumMatch[1] || semNumMatch[2] || "";

  const romanMatch = lower.match(/\b(?:sem(?:ester)?\s*[.\-:]?\s*(viii|vii|vi|iv|iii|ii|ix|v|i|x))\b/);
  if (romanMatch && ROMAN_MAP[romanMatch[1]]) return ROMAN_MAP[romanMatch[1]];

  const bareNum = lower.match(/\b([1-9])\b/);
  if (bareNum) return bareNum[1];

  return "";
}

function deriveCourseToken(source: string): string {
  const cleaned = source.trim();
  if (!cleaned) return "";

  for (const [pattern, abbr] of KNOWN_ABBREVIATIONS) {
    if (pattern.test(cleaned)) return abbr;
  }

  const words = cleaned
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^\d/.test(w) && !STOP_WORDS.has(w.toLowerCase()));

  if (words.length === 0) {
    return cleaned
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4)
      .toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  return words
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/**
 * Generates a standardized uppercase code from Class, Course, and Semester,
 * preserving scheme/batch identifiers when present (e.g. year, R-23, NSQF, Old/New/Rev).
 * Examples:
 *  - "4th Sem CSE" -> "CSE-4"
 *  - "1st Sem IT 2026 Onwards" -> "IT-1-2026"
 *  - "2nd Year D.Pharmacy" -> "DPH-2Y"
 *  - "4th Sem CSE (Old Scheme)" -> "CSE-4-OLD"
 *  - course "Mechanical Engineering", semester "6th Sem" -> "ME-6"
 */
export function generateClassCode(input: {
  className?: string;
  courseName?: string;
  semester?: string;
}): string {
  const className = (input.className ?? "").trim();
  const courseName = (input.courseName ?? "").trim();
  const semester = (input.semester ?? "").trim();

  if (!className && !courseName && !semester) return "";

  const courseToken =
    deriveCourseToken(courseName) || deriveCourseToken(className);
  const termToken =
    extractTermToken(semester) || extractTermToken(className);
  const schemeToken = extractSchemeToken(
    [className, semester, courseName].filter(Boolean).join(" ")
  );

  const parts: string[] = [];
  if (courseToken && termToken) {
    parts.push(courseToken, termToken);
  } else if (courseToken) {
    parts.push(courseToken);
  } else if (termToken) {
    parts.push("TERM", termToken);
  }

  if (schemeToken) {
    parts.push(schemeToken);
  }

  return parts.join("-").slice(0, 40);
}

/**
 * Strips scheme, batch year, and revision tags from a class label for clean A4 preview/print output.
 * Example: "1st Sem IT 2026 Onwards" -> "1st Sem IT"
 */
export function stripSchemeFromClassName(className: string): string {
  const original = className.trim();
  if (!original) return "";

  let cleaned = original
    // Remove parenthetical scheme/year notes e.g. "(2026 Onwards)", "(Scheme 2022)", "(Old Scheme)"
    .replace(
      /\(\s*(?:(?:old|new|rev(?:ised)?|legacy|nsqf|nep|cbcs|aicte|[b-z][\s\-]+scheme|scheme[\s\-:]*[a-z0-9]*|w\.?e\.?f\.?|batch|[rc][\s\-]?[12]\d|20\d{2}|19\d{2})[^)]*)\)/gi,
      " "
    )
    // Remove "w.e.f. 2026 Onwards" / "batch 2026 onwards" / "2026 onwards"
    .replace(
      /\b(?:w\.?\s*e\.?\s*f\.?|batch)?\s*(?:20\d{2}|19\d{2})(?:\s*[-–/]\s*(?:20)?\d{2})?\s+onwards?\b/gi,
      " "
    )
    // Remove "NSQF / NEP 2020 / CBCS / AICTE"
    .replace(/\b(?:nsqf|nep|cbcs|aicte)(?:[\s\-/]*(?:20\d{2}|19\d{2}))?\b/gi, " ")
    // Remove "Old Scheme", "New Scheme", "Revised Scheme", "Legacy Scheme", "I-Scheme", "K-Scheme", "Scheme 2022", "Scheme B"
    .replace(/\b(?:old|new|rev(?:ised)?\.?|legacy|[b-z])[\s\-]+scheme\b/gi, " ")
    .replace(/\bscheme[\s\-:]+(?:20\d{2}|19\d{2}|[a-z0-9]{1,6})\b/gi, " ")
    // Remove short revision codes like "R-23", "R23", "C-21", "Rev. 23"
    .replace(/\b(?:rev(?:ised)?[\s.\-:]*[12]\d|[rc][\s\-]?[12]\d)\b/gi, " ")
    // Remove standalone trailing year / year-range / edition word
    .replace(/\b(?:20\d{2}|19\d{2})(?:\s*[-–/]\s*(?:20)?\d{2})?\b/g, " ")
    .replace(/\b(?:onwards?|old|new|revised|rev\.?|legacy|scheme)\b/gi, " ")
    // Clean empty parens and stray punctuation/whitespace
    .replace(/\(\s*\)/g, " ")
    .replace(/[\s,;/\-–]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned) return original;
  // Clean any leftover unmatched trailing opening/closing bracket
  cleaned = cleaned.replace(/[\s(\[]+$/g, "").trim();
  return cleaned || original;
}
