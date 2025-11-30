
import { GoogleGenAI, Type } from "@google/genai";
import { ScanResult, SnatchResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// We use Flash for the raw parallel vision scans because:
// 1. It is extremely fast.
// 2. It supports thinkingBudget: 0 (disabled), which is required for low latency.
// 3. We run 4 of them in parallel, so we need a lightweight model.
const VISION_MODEL = "gemini-2.5-flash"; 

// We use 3-Pro for the merger because:
// 1. It has superior reasoning capabilities to resolve discrepancies between the 4 views.
// 2. It handles the complex logic of "which view is correct?".
const MERGER_MODEL = "gemini-3-pro-preview";

export interface WordDefinition {
  definition: string;
  partOfSpeech: string;
}

// Helper to rotate a base64 image
const rotateImage = (base64Data: string, degrees: number): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (degrees === 0) return resolve(base64Data);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Could not create canvas context'));

      // For 90 or 270 degrees, swap dimensions
      if (degrees === 90 || degrees === 270) {
        canvas.width = img.height;
        canvas.height = img.width;
      } else {
        canvas.width = img.width;
        canvas.height = img.height;
      }

      // Move to center, rotate, move back
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      resolve(dataUrl.split(',')[1]); // Remove prefix
    };
    img.onerror = reject;
    img.src = `data:image/jpeg;base64,${base64Data}`;
  });
};

// Single scan of one perspective
const scanPerspective = async (base64Image: string, rotation: number): Promise<ScanResult | null> => {
  try {
    const prompt = `
      You are a computer vision assistant for a word game. 
      Analyze this image (rotated ${rotation} degrees).
      
      Task 1: Loose Tiles (Pot)
      - Identify every single loose letter tile.
      - Be extremely precise with counts (e.g. if you see 3 'I's, list 'I' 3 times).
      - Watch for glares hiding letters like 'Q'.
      - Distinguish 'M' from 'W', 'N' from 'Z', and 'Q' from 'O'.
      
      Task 2: Existing Words
      - Read the words formed in the grid.
      
      Return JSON.
    `;

    const response = await ai.models.generateContent({
      model: VISION_MODEL,
      contents: {
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: base64Image } },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualSummary: { type: Type.STRING },
            potTiles: { type: Type.ARRAY, items: { type: Type.STRING } },
            existingWords: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["visualSummary", "potTiles", "existingWords"],
        },
        // Disable thinking for speed; we rely on the ensemble for accuracy
        thinkingConfig: { thinkingBudget: 0 }
      },
    });

    if (!response.text) return null;
    const json = JSON.parse(response.text);
    return {
      visualSummary: json.visualSummary,
      potTiles: (json.potTiles || []).map((t: string) => t.toUpperCase()),
      existingWords: (json.existingWords || []).map((w: string) => w.toUpperCase()),
    };
  } catch (error) {
    console.warn(`Scan failed for rotation ${rotation}:`, error);
    return null;
  }
};

export const scanImageForTiles = async (base64Image: string): Promise<ScanResult> => {
  try {
    // 1. Generate 4 rotated views (0, 90, 180, 270)
    // This helps with "M" vs "W", "N" vs "Z", and glare occlusion.
    const rotations = [0, 90, 180, 270];
    
    // 2. Run scans in parallel
    const scanPromises = rotations.map(async (deg) => {
      const rotatedBase64 = await rotateImage(base64Image, deg);
      return scanPerspective(rotatedBase64, deg);
    });

    const results = await Promise.all(scanPromises);
    const validResults = results.filter((r): r is ScanResult => r !== null);

    if (validResults.length === 0) {
      throw new Error("All image scans failed. Please try again.");
    }

    // 3. Merge results using AI reasoning
    const mergePrompt = `
      I analyzed a word game board from 4 different rotations to overcome glare and occlusion.
      Here are the 4 raw lists of detected tiles. There are discrepancies.
      
      Your Job: Determine the TRUE list of tiles.
      
      Rules for Merging:
      1. Recall Priority: If a tile (like 'Q' or 'Z') appears in at least 1-2 views but is missing in others (likely due to glare), INCLUDE IT.
      2. Orientation Consensus: If a tile is 'M' in two views and 'W' in two views, look at the other letters. Usually 'M' is more common, but use your best judgment based on the counts.
      3. Count Accuracy: BE CAREFUL with over-counting common letters.
         - If 3 views see 3 'I's and 1 view sees 4, TRUST THE MAJORITY (3).
         - Glare often splits tiles or creates artifacts. Do not simply take the maximum count. 
         - Only accept a higher count if at least 2 views agree, or if the "missing" view explicitly mentions glare blocking an area.
      4. Q vs O: If any view strongly detected a 'Q' (10 points), trust it over 'O'.
      
      Raw Data:
      ${JSON.stringify(validResults)}
      
      Return the final cleaned list in JSON.
    `;

    // Note: We do NOT set thinkingBudget here, allowing gemini-3-pro to use its default thinking capabilities
    const mergeResponse = await ai.models.generateContent({
      model: MERGER_MODEL,
      contents: mergePrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualSummary: { type: Type.STRING, description: "Explanation of how you resolved discrepancies (e.g. 'Detected Q in 90 degree view only...')" },
            potTiles: { type: Type.ARRAY, items: { type: Type.STRING } },
            existingWords: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["visualSummary", "potTiles", "existingWords"],
        }
      }
    });

    if (!mergeResponse.text) {
      // Fallback: just return the first result if merge fails
      return validResults[0];
    }

    const finalJson = JSON.parse(mergeResponse.text);
    return {
      visualSummary: finalJson.visualSummary,
      potTiles: (finalJson.potTiles || []).map((t: string) => t.toUpperCase()),
      existingWords: (finalJson.existingWords || []).map((w: string) => w.toUpperCase()),
    };

  } catch (error) {
    console.error("Multi-view Scan Failed:", error);
    throw error;
  }
};

/**
 * Uses AI to filter out snatches where the root word is preserved (semantic check).
 */
export const validateSnatchCandidates = async (candidates: SnatchResult[]): Promise<boolean[]> => {
  if (candidates.length === 0) return [];
  
  const batch = candidates.slice(0, 100); 

  try {
    const prompt = `
      You are a referee for a strict Anagrams/Snatch word game.
      
      Review the following list of word transformations (Original -> New).
      Mark each transformation as VALID (true) or INVALID (false) based on this rule:
      
      INVALID IF:
      - The new word is just an inflection or derivation sharing the same immediate etymological root.
      - Examples of INVALID: "Run" -> "Running", "Drive" -> "Drove", "Happy" -> "Happily", "Mouse" -> "Mice".
      
      VALID IF:
      - The meaning changes significantly.
      - The root is obscured or the word is completely unrelated (anagrammed).
      - Examples of VALID: "Pot" -> "Top", "Rat" -> "Art", "Cat" -> "Acts", "Live" -> "Evil".

      Input list:
      ${JSON.stringify(batch.map(c => ({ original: c.originalWord, new: c.newWord })))}
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.BOOLEAN },
          description: "Array of booleans corresponding to the input list. True = Valid snatch, False = Invalid (same root)."
        }
      }
    });
    
    if (response.text) {
        return JSON.parse(response.text);
    }
    return batch.map(() => true);

  } catch (error) {
    console.error("Validation failed", error);
    return batch.map(() => true);
  }
};

export const getWordDefinition = async (word: string): Promise<WordDefinition> => {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Define the word "${word}" simply in one sentence for a game player. Include its part of speech.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        definition: { type: Type.STRING },
                        partOfSpeech: { type: Type.STRING, description: "e.g., noun, verb, adj" }
                    },
                    required: ["definition", "partOfSpeech"]
                }
            }
        });
        
        if (response.text) {
            return JSON.parse(response.text);
        }
        return { definition: "Definition not available.", partOfSpeech: "" };
    } catch (e) {
        return { definition: "Definition not available.", partOfSpeech: "" };
    }
}

export const getBatchDefinitions = async (words: string[]): Promise<Record<string, WordDefinition>> => {
  if (words.length === 0) return {};

  try {
    const prompt = `
      Provide brief, one-sentence definitions for the following words. 
      Definitions should be simple and suitable for a word game player.
      Include the primary part of speech.
      Words: ${JSON.stringify(words)}
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              word: { type: Type.STRING },
              definition: { type: Type.STRING },
              partOfSpeech: { type: Type.STRING, description: "e.g., noun, verb, adj" }
            },
            required: ["word", "definition", "partOfSpeech"]
          }
        }
      }
    });

    if (response.text) {
      const list = JSON.parse(response.text) as { word: string, definition: string, partOfSpeech: string }[];
      const map: Record<string, WordDefinition> = {};
      list.forEach(item => {
        map[item.word.toUpperCase()] = { 
            definition: item.definition,
            partOfSpeech: item.partOfSpeech
        };
      });
      return map;
    }
    return {};

  } catch (error) {
    console.error("Batch definition failed:", error);
    return {};
  }
};
