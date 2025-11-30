
import React, { useState, useEffect, useRef } from 'react';
import { GameState, AnalysisStatus } from '../types';
import WordDisplay from './WordDisplay';
import { ArrowRight, Zap, RefreshCcw, Eye, MessageSquare, BookOpen, Loader2, X, Volume2, AlertTriangle } from 'lucide-react';
import { getWordDefinition, getBatchDefinitions, WordDefinition } from '../services/geminiService';

interface AnalysisResultsProps {
  gameState: GameState;
  status: AnalysisStatus;
  onReset: () => void;
}

const AnalysisResults: React.FC<AnalysisResultsProps> = ({ gameState, status, onReset }) => {
  const { potTiles, existingWords, possibleNewWords, possibleSnatches, visualSummary } = gameState;
  
  // Local cache for definitions
  const [definitionCache, setDefinitionCache] = useState<Record<string, WordDefinition>>({});
  
  const [definition, setDefinition] = useState<{word: string, data: WordDefinition} | null>(null);
  const [loadingDef, setLoadingDef] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  // Check if we are still validating any snatches
  const isValidating = possibleSnatches.some(s => s.validationStatus === 'PENDING');
  const isCalculating = status === AnalysisStatus.CALCULATING_MOVES;

  // Background fetch of definitions
  useEffect(() => {
    isMountedRef.current = true;
    
    if (isCalculating) return;

    const fetchDefinitionsInBackground = async () => {
      // Collect all unique words that might need definitions
      const allWords = new Set<string>();
      
      possibleNewWords.forEach(w => allWords.add(w));
      possibleSnatches.forEach(s => {
        allWords.add(s.originalWord);
        allWords.add(s.newWord);
      });
      existingWords.forEach(w => allWords.add(w));

      const wordsList = Array.from(allWords);
      if (wordsList.length === 0) return;

      // Chunk requests to avoid overly large prompts (e.g. 30 words per batch)
      const chunkSize = 30;
      for (let i = 0; i < wordsList.length; i += chunkSize) {
        if (!isMountedRef.current) return;
        
        const chunk = wordsList.slice(i, i + chunkSize);
        try {
          // Fire and forget - update state when done
          const definitions = await getBatchDefinitions(chunk);
          
          if (isMountedRef.current) {
            setDefinitionCache(prev => ({ ...prev, ...definitions }));
          }
        } catch (err) {
          console.warn("Background definition fetch failed for chunk", i);
        }
      }
    };

    fetchDefinitionsInBackground();

    return () => {
      isMountedRef.current = false;
    };
  }, [possibleNewWords, possibleSnatches, existingWords, isCalculating]);


  const handleWordClick = async (word: string) => {
    const upperWord = word.toUpperCase();
    
    // Check cache first (Optimistic)
    if (definitionCache[upperWord]) {
      setDefinition({ word, data: definitionCache[upperWord] });
      return;
    }

    // Fallback to fetch on demand if not yet cached
    if (loadingDef) return;
    setLoadingDef(word);
    setDefinition(null);
    
    const defData = await getWordDefinition(word);
    
    if (isMountedRef.current) {
      setDefinitionCache(prev => ({ ...prev, [upperWord]: defData }));
      setDefinition({ word, data: defData });
      setLoadingDef(null);
    }
  };
  
  const handlePronounce = (e: React.MouseEvent, text: string) => {
    e.stopPropagation();
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(utterance);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8 animate-fade-in relative">
      
      {/* Definition Modal / Overlay */}
      {(definition || loadingDef) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/20 backdrop-blur-sm" onClick={() => { setDefinition(null); setLoadingDef(null); }}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full animate-scale-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <div className="flex flex-col">
                 <div className="flex items-center gap-3">
                    <h3 className="text-2xl font-bold text-gray-900 capitalize">
                        {loadingDef || definition?.word}
                    </h3>
                    {(definition && !loadingDef) && (
                        <button 
                            onClick={(e) => handlePronounce(e, definition.word)}
                            className="p-1.5 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                            title="Pronounce"
                        >
                            <Volume2 size={18} />
                        </button>
                    )}
                 </div>
                 {definition?.data.partOfSpeech && !loadingDef && (
                    <span className="text-sm italic text-gray-500 font-medium">
                        {definition.data.partOfSpeech.toLowerCase()}
                    </span>
                 )}
              </div>
              <button 
                onClick={() => { setDefinition(null); setLoadingDef(null); }}
                className="p-1 hover:bg-gray-100 rounded-full text-gray-500"
              >
                <X size={20} />
              </button>
            </div>
            
            {loadingDef ? (
               <div className="flex items-center gap-2 text-gray-500 py-4">
                 <Loader2 className="animate-spin" size={20} />
                 Getting definition...
               </div>
            ) : (
               <div className="flex gap-3">
                 <BookOpen className="text-blue-500 shrink-0 mt-1" size={20} />
                 <p className="text-gray-700 leading-relaxed">
                   {definition?.data.definition}
                 </p>
               </div>
            )}
          </div>
        </div>
      )}

      {/* Visual Summary / Confidence Check */}
      <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex flex-col sm:flex-row gap-4 text-sm text-gray-600">
        <div className="flex gap-3 items-start">
          <div className="mt-0.5 text-orange-500 shrink-0">
            <Eye size={18} />
          </div>
          <div>
            <span className="font-semibold text-gray-700 block mb-1">AI Vision Scan:</span> 
            {visualSummary}
          </div>
        </div>
      </div>

      {/* Game State Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pot */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-orange-100">
          <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span className="w-2 h-8 bg-orange-400 rounded-full"></span>
            Pot Tiles
            <span className="text-sm font-normal text-gray-500 ml-auto">{potTiles.length} detected</span>
          </h3>
          <div className="flex flex-wrap gap-2 p-4 bg-orange-50/50 rounded-xl min-h-[100px] content-start">
            {potTiles.length > 0 ? (
              potTiles.map((l, i) => <WordDisplay key={i} word={l} size="md" />)
            ) : (
              <p className="text-gray-400 italic text-sm">No loose tiles detected.</p>
            )}
          </div>
        </div>

        {/* Existing Words */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
          <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">
             <span className="w-2 h-8 bg-blue-400 rounded-full"></span>
            Existing Words
            <span className="text-sm font-normal text-gray-500 ml-auto">{existingWords.length} detected</span>
          </h3>
          <div className="flex flex-wrap gap-3 p-4 bg-blue-50/50 rounded-xl min-h-[100px] content-start">
            {existingWords.length > 0 ? (
              existingWords.map((w, i) => (
                <div key={i} className="bg-white px-2 py-1 rounded-lg border border-blue-100 shadow-sm cursor-pointer hover:bg-blue-50 transition-colors" onClick={() => handleWordClick(w)}>
                  <span className="font-medium text-gray-700 tracking-widest">{w}</span>
                </div>
              ))
            ) : (
              <p className="text-gray-400 italic text-sm">No existing words detected.</p>
            )}
          </div>
        </div>
      </div>

      <div className="h-px bg-gray-200 w-full my-6"></div>

      {/* Strategies Section */}
      <div className="space-y-8">
        
        {/* Snatch Opportunities */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-purple-100 rounded-lg text-purple-600">
                <Zap size={24} />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Snatch Opportunities ({isCalculating ? '...' : possibleSnatches.length})</h2>
            </div>
            {isCalculating ? (
               <div className="flex items-center gap-2 text-xs text-orange-600 bg-orange-50 px-3 py-1 rounded-full animate-pulse">
                <Loader2 size={12} className="animate-spin" />
                Calculating best moves...
              </div>
            ) : isValidating && (
              <div className="flex items-center gap-2 text-xs text-purple-600 bg-purple-50 px-3 py-1 rounded-full animate-pulse">
                <Loader2 size={12} className="animate-spin" />
                Checking root words...
              </div>
            )}
          </div>
          
          {isCalculating ? (
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1,2,3,4].map(i => (
                    <div key={i} className="h-24 bg-gray-100 rounded-xl animate-pulse"></div>
                ))}
             </div>
          ) : possibleSnatches.length === 0 ? (
            <div className="bg-gray-50 p-8 rounded-xl text-center text-gray-500">
              No snatch opportunities found with the current tiles.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {possibleSnatches.map((snatch, idx) => {
                const isInvalid = snatch.validationStatus === 'INVALID';
                
                return (
                  <div 
                    key={idx} 
                    className={`
                      relative p-5 rounded-xl border-l-4 transition-all group
                      ${isInvalid 
                        ? 'bg-red-50 border-red-200 opacity-80' 
                        : 'bg-white shadow-md border-purple-500 hover:shadow-lg'
                      }
                    `}
                  >
                    {/* Status Badge */}
                    {isInvalid && (
                      <div className="absolute top-2 right-2 flex items-center gap-1 text-[10px] font-bold uppercase text-red-500 bg-red-100 px-2 py-0.5 rounded-full">
                         <AlertTriangle size={10} /> Same Root
                      </div>
                    )}

                    <div className="flex items-center justify-between mb-3">
                      <div className={`text-xs font-semibold uppercase tracking-wider ${isInvalid ? 'text-red-400' : 'text-gray-500'}`}>
                        Steal
                      </div>
                      <div className="flex gap-1">
                        {snatch.addedTiles.map((tile, tIdx) => (
                          <span key={tIdx} className={`text-xs font-bold px-2 py-0.5 rounded-sm border ${isInvalid ? 'text-red-600 bg-red-100 border-red-200' : 'text-purple-600 bg-purple-50 border-purple-100'}`}>
                            +{tile}
                          </span>
                        ))}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      <div className="opacity-60 grayscale scale-90 origin-left cursor-pointer hover:opacity-80" onClick={() => handleWordClick(snatch.originalWord)}>
                        <WordDisplay word={snatch.originalWord} size="sm" />
                      </div>
                      <ArrowRight className={`${isInvalid ? 'text-red-200' : 'text-purple-300'} flex-shrink-0`} size={20} />
                      <div 
                        className={`cursor-pointer p-1 -m-1 rounded transition-colors ${isInvalid ? 'hover:bg-red-100' : 'hover:bg-purple-50'}`}
                        onClick={() => handleWordClick(snatch.newWord)}
                        title="Click for definition"
                      >
                        <WordDisplay word={snatch.newWord} size="md" highlightIndices={[]} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* New Word Suggestions */}
        <div className="space-y-4">
           <div className="flex items-center gap-2 mb-2">
            <div className="p-2 bg-green-100 rounded-lg text-green-600">
              <MessageSquare size={24} />
            </div>
            <h2 className="text-xl font-bold text-gray-800">New Words from Pot ({isCalculating ? '...' : possibleNewWords.length})</h2>
          </div>
          
          {isCalculating ? (
             <div className="flex gap-3 flex-wrap">
                {[1,2,3,4,5].map(i => (
                    <div key={i} className="h-10 w-24 bg-gray-100 rounded-lg animate-pulse"></div>
                ))}
             </div>
          ) : possibleNewWords.length === 0 ? (
            <p className="text-gray-500 italic bg-gray-50 p-4 rounded-lg">No valid words (4+ letters) found in the pot.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {possibleNewWords.map((word, idx) => (
                 <div 
                   key={idx} 
                   className="bg-white px-4 py-2 rounded-lg shadow-sm border border-gray-200 cursor-pointer hover:border-green-300 hover:shadow-md transition-all"
                   onClick={() => handleWordClick(word)}
                  >
                    <WordDisplay word={word} size="sm" />
                 </div>
              ))}
            </div>
          )}
        </div>

      </div>

      <div className="flex justify-center pt-8 pb-12">
        <button
          onClick={onReset}
          className="flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 transition-colors shadow-lg font-medium"
        >
          <RefreshCcw size={18} />
          Scan Another Board
        </button>
      </div>
    </div>
  );
};

export default AnalysisResults;
