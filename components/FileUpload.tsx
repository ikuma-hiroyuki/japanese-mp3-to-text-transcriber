
import React, { useCallback, useState } from 'react';
import { UploadIcon, AudioFileIcon } from './Icons';

interface FileUploadProps {
  onFilesSelect: (files: FileList | null) => void;
  file: File | null;
}

const FileUpload: React.FC<FileUploadProps> = ({ onFilesSelect, file }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      onFilesSelect(files);
    }
  };

  const handleDrop = useCallback((event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onFilesSelect(event.dataTransfer.files);
      event.dataTransfer.clearData();
    }
  }, [onFilesSelect]);

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDragEnter = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  return (
    <div className="w-full">
      <label
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        className={`flex justify-center items-center w-full h-48 px-4 transition-all duration-300 bg-gray-800 border-2 border-dashed rounded-xl cursor-pointer
          ${isDragging ? 'border-blue-400 bg-gray-700/50' : 'border-gray-600 hover:border-gray-500'}
          ${file ? 'border-green-500/70' : ''}`}
      >
        <div className="text-center">
          {file ? (
            <div className="flex flex-col items-center text-gray-300">
                <AudioFileIcon className="w-12 h-12 text-green-400 mb-2"/>
                <span className="font-semibold text-green-400">File Selected</span>
                <p className="text-sm text-gray-400 break-all">{file.name}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-gray-400">
              <UploadIcon className="w-12 h-12 mb-2" />
              <p className="font-semibold">
                <span className="text-blue-400">Click to upload</span> or drag and drop
              </p>
              <p className="text-xs">MP3 files only</p>
            </div>
          )}
        </div>
        <input
          type="file"
          id="file-upload"
          className="hidden"
          accept="audio/mpeg"
          onChange={handleFileChange}
          multiple
        />
      </label>
    </div>
  );
};

export default FileUpload;
