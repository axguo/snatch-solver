
import { SnatchResult } from '../types';

// Standard Scrabble/Anagrams dictionary (ENABLE1)
const DICTIONARY_URL = 'https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt';

// In-memory dictionary cache: Key = Alphabetized letters (e.g., "aet"), Value = List of words (e.g., ["ate", "eat", "tea"])
let anagramMap: Map<string, string[]> | null = null;
let wordSet: Set<string> | null = null;

export const loadDictionary = async (): Promise<void> => {
  if (anagramMap) return; // Already loaded

  try {
    const response = await fetch(DICTIONARY_URL);
    const text = await response.text();
    const words = text.split(/\r?\n/);

    anagramMap = new Map();
    wordSet = new Set();

    for (const word of words) {
      const cleanWord = word.trim().toUpperCase();
      if (cleanWord.length < 2) continue;

      wordSet.add(cleanWord);

      const key = cleanWord.split('').sort().join('');
      if (!anagramMap.has(key)) {
        anagramMap.set(key, []);
      }
      anagramMap.get(key)?.push(cleanWord);
    }
    console.log(`Dictionary loaded: ${words.length} words`);
  } catch (error) {
    console.error("Failed to load dictionary:", error);
    throw new Error("Could not load game dictionary. Please check internet connection.");
  }
};

/**
 * Checks if a snatch is "trivial".
 * STRICT RULE: If the original word is intact ANYWHERE inside the new word, it is invalid.
 * This forces a rearrangement of the root letters.
 */
const isTrivialSnatch = (original: string, newWord: string): boolean => {
  // Example: FACTOR -> COFACTOR (Invalid, FACTOR is inside)
  // Example: POT -> SPOT (Invalid, POT is inside)
  // Example: POT -> TOP (Valid, rearranged)
  // Example: POT -> STOP (Valid, rearranged, POT is NOT intact inside STOP - "TOP" is, but "POT" is not)
  
  if (newWord.includes(original)) {
    return true; 
  }
  
  return false;
};

/**
 * Finds all valid words that can be made from the pot tiles.
 * Min length 4.
 */
export const findNewWords = (potTiles: string[]): string[] => {
  if (!anagramMap) return [];
  const results: Set<string> = new Set();
  const potCounts = getCharCounts(potTiles.join(''));

  for (const word of wordSet!) {
    if (word.length < 4) continue;
    if (canMakeWord(word, potCounts)) {
      results.add(word);
    }
  }

  // Sort by length (descending) then alphabetical
  return Array.from(results).sort((a, b) => b.length - a.length || a.localeCompare(b));
};

/**
 * Finds snatch opportunities.
 */
export const findSnatches = (existingWords: string[], potTiles: string[]): SnatchResult[] => {
  if (!anagramMap || !wordSet) return [];
  
  const results: SnatchResult[] = [];
  const potCounts = getCharCounts(potTiles.join(''));

  for (const existingWord of existingWords) {
    const baseCounts = getCharCounts(existingWord);
    
    for (const candidateWord of wordSet) {
      // Pruning: Candidate must be strictly longer than existing
      if (candidateWord.length <= existingWord.length) continue;
      
      // Check if candidate contains all letters of existing word
      const neededForCandidate = getCharCounts(candidateWord);
      
      if (!isSubset(baseCounts, neededForCandidate)) continue;
      
      // Calculate what tiles are needed from the pot
      const remainder = subtractCounts(neededForCandidate, baseCounts);
      
      // Check if pot has these remainder tiles
      if (canMakeFromCounts(remainder, potCounts)) {
        
        // Filter Trivial Snatches (Local strict check)
        if (isTrivialSnatch(existingWord, candidateWord)) continue;

        // Construct the added tiles array
        const addedTiles: string[] = [];
        for (const [char, count] of Object.entries(remainder)) {
            for(let i=0; i<count; i++) addedTiles.push(char);
        }

        results.push({
          originalWord: existingWord,
          newWord: candidateWord,
          addedTiles: addedTiles.sort(),
          explanation: `Add ${addedTiles.join('')} to ${existingWord}`
        });
      }
    }
  }

  // Sort: Prefer using more tiles from pot, then longer words
  return results.sort((a, b) => {
    // Priority 1: Multi-tile snatches (length of added tiles)
    if (b.addedTiles.length !== a.addedTiles.length) {
        return b.addedTiles.length - a.addedTiles.length;
    }
    // Priority 2: Total word length
    return b.newWord.length - a.newWord.length;
  });
};


// --- Helpers ---

type CharCounts = Record<string, number>;

const getCharCounts = (str: string): CharCounts => {
  const counts: CharCounts = {};
  for (const char of str.toUpperCase()) {
    counts[char] = (counts[char] || 0) + 1;
  }
  return counts;
};

// Check if 'word' can be made from 'available' counts
const canMakeWord = (word: string, available: CharCounts): boolean => {
  const needed = getCharCounts(word);
  return isSubset(needed, available);
};

const canMakeFromCounts = (needed: CharCounts, available: CharCounts): boolean => {
    return isSubset(needed, available);
}

// Returns true if 'subset' is contained within 'superset'
const isSubset = (subset: CharCounts, superset: CharCounts): boolean => {
  for (const char in subset) {
    if ((superset[char] || 0) < subset[char]) return false;
  }
  return true;
};

// Returns a - b (assuming b is subset of a)
const subtractCounts = (a: CharCounts, b: CharCounts): CharCounts => {
  const result: CharCounts = { ...a };
  for (const char in b) {
    if (result[char]) {
      result[char] -= b[char];
      if (result[char] <= 0) delete result[char];
    }
  }
  return result;
};
