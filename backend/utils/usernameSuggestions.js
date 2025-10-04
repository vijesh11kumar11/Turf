const User = require('../models/User');

// Escape regex special characters in a string
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generate a list of available username suggestions for a taken base username.
 * Strategy:
 * 1. Fetch existing usernames that start with the lower-cased base (case-insensitive via usernameLower field)
 * 2. Generate deterministic incremental candidates (base + number)
 * 3. If still short, add variants with underscore (base + '_' + number)
 * 4. Fill remaining slots with random 2–3 digit suffixes ensuring uniqueness
 * All checks are done against the in-memory set gathered from a single initial query.
 * @param {string} base Base username requested by user
 * @param {number} count Number of suggestions desired (default 5)
 * @returns {Promise<string[]>}
 */
async function generateUsernameSuggestions(base, count = 5) {
  if (!base || typeof base !== 'string') return [];
  // Basic sanitization: trim spaces, collapse internal spaces, remove disallowed chars (keep alnum + _ .)
  const cleaned = base.trim().replace(/\s+/g, '').replace(/[^a-zA-Z0-9_.]/g, '');
  if (!cleaned) return [];
  const lower = cleaned.toLowerCase();

  // Pull existing usernames that begin with cleaned (case-insensitive via usernameLower)
  const existing = await User.find({ usernameLower: { $regex: '^' + escapeRegex(lower) } }).select('usernameLower');
  const existingSet = new Set(existing.map(u => u.usernameLower));
  const suggestions = [];

  function tryAdd(candidate) {
    const cLower = candidate.toLowerCase();
    if (!existingSet.has(cLower) && cLower !== lower && !suggestions.includes(candidate)) {
      suggestions.push(candidate);
      existingSet.add(cLower); // avoid reusing
    }
  }

  // 1. Incremental numeric suffixes
  for (let i = 1; i <= 50 && suggestions.length < count; i++) {
    tryAdd(`${cleaned}${i}`);
  }

  // 2. Underscore numeric variants
  for (let i = 1; i <= 50 && suggestions.length < count; i++) {
    tryAdd(`${cleaned}_${i}`);
  }

  // 3. Random short numeric/alpha suffixes
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let safety = 0;
  while (suggestions.length < count && safety < 200) {
    safety++;
    const randDigits = Math.random() < 0.5
      ? Math.floor(Math.random() * 1000).toString().padStart(2, '0')
      : Array.from({ length: 3 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    tryAdd(`${cleaned}${randDigits}`);
  }

  return suggestions.slice(0, count);
}

module.exports = { generateUsernameSuggestions };
