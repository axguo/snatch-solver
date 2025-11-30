import React, { useRef, useState } from 'react';
import { Camera, Upload, Image as ImageIcon, ScanEye } from 'lucide-react';

interface ImageUploadProps {
  onImageSelected: (base64: string) => void;
}

const ImageUpload: React.FC<ImageUploadProps> = ({ onImageSelected }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      // Remove data URL prefix for API
      const base64 = result.split(',')[1];
      onImageSelected(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  return (
    <div className="w-full max-w-xl mx-auto">
      <div 
        className={`
          relative overflow-hidden rounded-3xl border-4 border-dashed transition-all duration-300
          ${isDragging ? 'border-orange-500 bg-orange-50 scale-[1.02]' : 'border-gray-200 bg-white hover:border-orange-300'}
        `}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div className="p-10 text-center flex flex-col items-center justify-center min-h-[350px]">
          
          <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mb-6 text-orange-600 animate-bounce-slow">
            <Camera size={36} />
          </div>

          <h3 className="text-2xl font-bold text-gray-900 mb-2">
            Analyze Your Game
          </h3>
          <p className="text-gray-500 mb-8 max-w-xs mx-auto text-sm">
            Snap a photo of the board. We'll identify loose tiles and find the best snatches.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 w-full max-w-sm justify-center">
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 bg-gray-900 text-white px-6 py-4 rounded-xl hover:bg-gray-800 transition-transform active:scale-95 font-medium shadow-xl shadow-gray-200"
            >
              <Camera size={20} />
              Take Photo
            </button>
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-200 px-6 py-4 rounded-xl hover:bg-gray-50 transition-colors font-medium"
            >
              <Upload size={20} />
              Upload
            </button>
          </div>

          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* Pro Tips for Accuracy */}
      <div className="mt-8 bg-blue-50 border border-blue-100 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3 text-blue-800 font-semibold">
          <ScanEye size={18} />
          <span>Tips for Best Accuracy</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-blue-900/70">
          <div className="flex flex-col gap-1">
            <span className="font-medium text-blue-900">Spread them out</span>
            <span>Ensure loose tiles aren't overlapping each other.</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-blue-900">Good Lighting</span>
            <span>Avoid glare on the plastic tiles which hides letters.</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-blue-900">Include Everything</span>
            <span>Keep the pot and existing words in one frame.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ImageUpload;