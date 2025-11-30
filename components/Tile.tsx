import React from 'react';

interface TileProps {
  letter: string;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

const Tile: React.FC<TileProps> = ({ letter, size = 'md', highlight = false }) => {
  const sizeClasses = {
    sm: 'w-6 h-6 text-xs border',
    md: 'w-8 h-8 text-sm border-2',
    lg: 'w-10 h-10 text-base border-2',
  };

  const baseClasses = "flex items-center justify-center font-bold rounded-sm select-none shadow-sm transition-transform hover:-translate-y-0.5";
  const colorClasses = highlight 
    ? "bg-amber-100 border-amber-300 text-amber-900" 
    : "bg-orange-50 border-orange-200 text-gray-800";

  return (
    <div className={`${baseClasses} ${sizeClasses[size]} ${colorClasses}`}>
      {letter.toUpperCase()}
    </div>
  );
};

export default Tile;