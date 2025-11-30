
export interface SnatchResult {
  originalWord: string;
  addedTiles: string[];
  newWord: string;
  explanation?: string;
  validationStatus?: 'PENDING' | 'VALID' | 'INVALID';
}

// What comes back from the AI (Vision only)
export interface ScanResult {
  visualSummary: string;
  potTiles: string[];
  existingWords: string[];
}

// What we calculate locally
export interface GameAnalysis {
  possibleNewWords: string[];
  possibleSnatches: SnatchResult[];
}

export interface GameState extends ScanResult, GameAnalysis {}

export enum AnalysisStatus {
  IDLE = 'IDLE',
  LOADING_DICTIONARY = 'LOADING_DICTIONARY',
  ANALYZING_IMAGE = 'ANALYZING_IMAGE',
  CALCULATING_MOVES = 'CALCULATING_MOVES',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface AnalysisError {
  message: string;
}
