import React, { useCallback, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export default function FileUpload({ label, onFileSelect, accept = ".pdf,.docx", optional = false }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState("");

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragOver(true);
    } else if (e.type === "dragleave") {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setSelectedFileName(file.name);
      onFileSelect(file);
    }
  }, [onFileSelect]);

  const handleChange = function(e) {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFileName(file.name);
      onFileSelect(file);
    }
  };

  return (
    <div className="w-full flex flex-col gap-2 mb-6">
      <label className="text-sm font-semibold text-gray-300">
        {label} 
        {optional && <span className="text-gray-500 ml-2 font-normal">(Optional)</span>}
      </label>
      <div 
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
          isDragOver 
            ? 'border-electricBlue bg-electricBlue/10' 
            : 'border-white/10 bg-surface/50 hover:bg-surface hover:border-white/20'
        }`}
      >
        <UploadCloud className={`w-8 h-8 mb-2 ${isDragOver ? 'text-electricBlue' : 'text-gray-400'}`} />
        <p className="text-sm text-gray-300">
          {selectedFileName ? (
            <span className="text-electricBlue font-medium">{selectedFileName}</span>
          ) : (
            <>
              Click to upload or drag and drop<br />
              <span className="text-xs text-gray-500 text-center w-full block mt-1">Accepts {accept}</span>
            </>
          )}
        </p>
        <input 
          type="file" 
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
          accept={accept}
          onChange={handleChange}
        />
      </div>
    </div>
  );
}
