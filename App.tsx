
import React, { useState, useEffect } from 'react';
import { GameState, AnalysisStatus, AnalysisError, ScanResult, SnatchResult } from './types';
import { scanImageForTiles, validateSnatchCandidates } from './services/geminiService';
import { loadDictionary, findNewWords, findSnatches } from './utils/gameLogic';
import ImageUpload from './components/ImageUpload';
import AnalysisResults from './components/AnalysisResults';
import { Loader2, AlertCircle, BookOpenCheck } from 'lucide-react';

function App() {
  const [status, setStatus] = useState<AnalysisStatus>(AnalysisStatus.LOADING_DICTIONARY);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [error, setError] = useState<AnalysisError | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  // Load dictionary on mount
  useEffect(() => {
    loadDictionary()
      .then(() => setStatus(AnalysisStatus.IDLE))
      .catch((err) => {
        setError({ message: "Failed to load dictionary. Please check your internet connection." });
        setStatus(AnalysisStatus.ERROR);
      });
  }, []);

  const handleImageSelected = async (base64: string) => {
    setCapturedImage(`data:image/jpeg;base64,${base64}`);
    setStatus(AnalysisStatus.ANALYZING_IMAGE);
    setError(null);

    try {
      // Step 1: Vision (AI)
      const scanResult: ScanResult = await scanImageForTiles(base64);
      
      // Update state immediately so user sees what letters were found
      setGameState({
        ...scanResult,
        possibleNewWords: [],
        possibleSnatches: []
      });
      setStatus(AnalysisStatus.CALCULATING_MOVES);
      
      // Step 2: Logic (Local Code)
      // Slight delay to allow UI to render the found letters
      setTimeout(async () => {
        try {
          const possibleNewWords = findNewWords(scanResult.potTiles);
          const rawSnatches = findSnatches(scanResult.existingWords, scanResult.potTiles);

          // Initial State: Show results immediately, mark snatches as PENDING validation
          const initialSnatches: SnatchResult[] = rawSnatches.map(s => ({ 
            ...s, 
            validationStatus: 'PENDING' as const
          }));

          setGameState({
            ...scanResult,
            possibleNewWords,
            possibleSnatches: initialSnatches
          });
          setStatus(AnalysisStatus.SUCCESS);

          // Step 3: Semantic Filtering (AI - Background)
          // We filter the raw snatches to remove "same root" words that logic missed (like happy -> happily)
          if (rawSnatches.length > 0) {
            validateSnatchCandidates(rawSnatches)
              .then((validFlags) => {
                setGameState((prevState) => {
                  if (!prevState) return null;
                  
                  const updatedSnatches = prevState.possibleSnatches.map((snatch, idx) => {
                    // If we have a flag for this index, use it. Otherwise (if list was truncated), assume VALID.
                    if (idx < validFlags.length) {
                       return {
                         ...snatch,
                         validationStatus: validFlags[idx] ? ('VALID' as const) : ('INVALID' as const)
                       };
                    }
                    return { ...snatch, validationStatus: 'VALID' as const };
                  });

                  return {
                    ...prevState,
                    possibleSnatches: updatedSnatches
                  };
                });
              })
              .catch(console.error);
          }

        } catch (calcError: any) {
           setError({ message: "Error calculating moves: " + calcError.message });
           setStatus(AnalysisStatus.ERROR);
        }
      }, 100);

    } catch (err: any) {
      setError({ message: err.message || "Failed to analyze image. Please try again." });
      setStatus(AnalysisStatus.ERROR);
    }
  };

  const handleReset = () => {
    setStatus(AnalysisStatus.IDLE);
    setGameState(null);
    setCapturedImage(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-orange-200 shadow-md">
              S
            </div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">Snatch Master</h1>
          </div>
          <div className="text-xs font-medium px-3 py-1 bg-gray-100 rounded-full text-gray-500 flex items-center gap-1">
             <BookOpenCheck size={12} /> Dictionary Mode
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto p-4 md:p-8">
        
        {/* Loading Dictionary State */}
        {status === AnalysisStatus.LOADING_DICTIONARY && (
           <div className="flex flex-col items-center justify-center min-h-[50vh] animate-fade-in">
             <Loader2 className="w-8 h-8 text-gray-400 animate-spin mb-4" />
             <p className="text-gray-500">Loading Game Dictionary...</p>
           </div>
        )}

        {/* IDLE State */}
        {status === AnalysisStatus.IDLE && (
          <div className="py-8 animate-fade-in">
            <ImageUpload onImageSelected={handleImageSelected} />
          </div>
        )}

        {/* ANALYZING State (Vision only) */}
        {status === AnalysisStatus.ANALYZING_IMAGE && (
          <div className="flex flex-col items-center justify-center min-h-[50vh] animate-fade-in">
             <div className="relative mb-8">
               {capturedImage && (
                 <img 
                   src={capturedImage} 
                   alt="Analyzing" 
                   className="w-32 h-32 object-cover rounded-2xl opacity-50 blur-sm"
                 />
               )}
               <div className="absolute inset-0 flex items-center justify-center">
                   <Loader2 className="w-12 h-12 text-orange-600 animate-spin" />
               </div>
             </div>
             
             <h2 className="text-2xl font-bold text-gray-900 mb-2">
               Scanning Tiles...
             </h2>
             <p className="text-gray-500 text-center max-w-md">
               Gemini is identifying the letters on your board from multiple angles.
             </p>
          </div>
        )}

        {/* ERROR State */}
        {status === AnalysisStatus.ERROR && (
          <div className="flex flex-col items-center justify-center min-h-[50vh] animate-fade-in">
            <div className="p-4 bg-red-100 rounded-full text-red-600 mb-6">
              <AlertCircle size={48} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Analysis Failed</h2>
            <p className="text-gray-600 text-center mb-8 max-w-md">
              {error?.message}
            </p>
            <button 
              onClick={handleReset}
              className="px-6 py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors font-medium"
            >
              Try Again
            </button>
          </div>
        )}

        {/* SUCCESS OR CALCULATING - Show Results (Partial or Complete) */}
        {(status === AnalysisStatus.SUCCESS || status === AnalysisStatus.CALCULATING_MOVES) && gameState && (
          <AnalysisResults gameState={gameState} status={status} onReset={handleReset} />
        )}
      </main>

      <footer className="py-6 text-center text-gray-400 text-sm">
        &copy; {new Date().getFullYear()} Snatch Master. Rules based on standard Anagrams.
      </footer>
    </div>
  );
}

export default App;
