import React from 'react';
import Tile from './Tile';

interface WordDisplayProps {
  word: string;
  highlightIndices?: number[]; // Indices of letters to highlight (e.g. added tiles)
  size?: 'sm' | 'md' | 'lg';
}

const WordDisplay: React.FC<WordDisplayProps> = ({ word, highlightIndices = [], size = 'md' }) => {
  return (
    <div className="flex gap-1 flex-wrap">
      {word.split('').map((char, idx) => (
        <Tile 
          key={`${char}-${idx}`} 
          letter={char} 
          size={size} 
          highlight={highlightIndices.includes(idx)} 
        />
      ))}
    </div>
  );
};

export default WordDisplay;