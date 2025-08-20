
import React, { useState } from 'react';
import Loader from './Loader';
import { ErrorIcon, ClipboardIcon, CheckIcon, DownloadIcon } from './Icons';

interface TranscriptionDisplayProps {
  isProcessing: boolean;
  processStatus: string;
  processProgress: number;
  error: string;
  transcribedText: string;
  transcriptionTokens: number | null;
  alignmentTokens: number | null;
  fileName: string;
}

const TranscriptionDisplay: React.FC<TranscriptionDisplayProps> = ({ isProcessing, processStatus, processProgress, error, transcribedText, transcriptionTokens, alignmentTokens, fileName }) => {
  const [isCopied, setIsCopied] = useState(false);

  const handleCopyClick = () => {
    if (!transcribedText || isCopied) return;
    navigator.clipboard.writeText(transcribedText).then(() => {
      setIsCopied(true);
      setTimeout(() => {
        setIsCopied(false);
      }, 2000); // Reset after 2 seconds
    }).catch(err => {
      console.error('Failed to copy text: ', err);
    });
  };

  const handleDownloadClick = () => {
    if (!transcribedText) return;

    // Use the original file name, remove the extension, and add a suffix.
    // If the original name was 'New Job', use a generic name.
    const baseName = fileName === 'New Job' 
      ? 'transcription' 
      : fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
      
    const downloadFilename = `${baseName}.txt`;

    const blob = new Blob([transcribedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = downloadFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };


  const renderContent = () => {
    if (isProcessing) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-gray-400">
          <Loader />
          <p className="mt-4 text-lg font-semibold">{processStatus}</p>
          <div className="w-full bg-gray-700 rounded-full h-2.5 mt-3">
            <div 
              className="bg-blue-400 h-2.5 rounded-full transition-all duration-500 ease-in-out" 
              style={{ width: `${processProgress}%` }}
              role="progressbar"
              aria-valuenow={processProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Transcription progress"
            ></div>
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-red-400">
          <ErrorIcon className="w-12 h-12 mb-3" />
          <p className="font-semibold">Transcription Failed</p>
          <p className="text-sm text-center text-red-400/80">{error}</p>
        </div>
      );
    }

    if (transcribedText) {
      const hasTokens = transcriptionTokens !== null || alignmentTokens !== null;
      return (
        <div>
            <div className="flex justify-between items-center mb-1">
              <h2 className="text-xl font-semibold text-gray-200">Transcription Result:</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadClick}
                  className="flex items-center justify-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 bg-gray-700 text-gray-300 hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-blue-500"
                  aria-label="Download transcription as a TXT file"
                >
                  <DownloadIcon className="w-5 h-5" />
                  <span>Download</span>
                </button>
                <button
                  onClick={handleCopyClick}
                  disabled={isCopied}
                  className={`flex items-center justify-center gap-2 w-[110px] px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 ${
                    isCopied
                      ? 'bg-green-500/20 text-green-400 cursor-default'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600 focus:ring-blue-500'
                  }`}
                  aria-live="polite"
                >
                  {isCopied ? (
                    <>
                      <CheckIcon className="w-5 h-5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <ClipboardIcon className="w-5 h-5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {hasTokens && (
              <p className="text-xs text-gray-500 mb-3">
                Tokens Used:
                {transcriptionTokens !== null && ` ${transcriptionTokens.toLocaleString()} (Transcription)`}
                {transcriptionTokens !== null && alignmentTokens !== null && ' +'}
                {alignmentTokens !== null && ` ${alignmentTokens.toLocaleString()} (Alignment)`}
              </p>
            )}
            <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">{transcribedText}</p>
        </div>
      );
    }

    return (
      <div className="text-center text-gray-500 h-full flex flex-col justify-center items-center">
        <p className="text-lg">Your transcription will appear here.</p>
        <p className="text-sm">Upload an MP3 and click "Transcribe Audio" to begin.</p>
      </div>
    );
  };
  
  return (
    <div className="mt-6 w-full min-h-[12rem] p-6 bg-gray-900/70 rounded-xl border border-gray-700 transition-all duration-300">
        {renderContent()}
    </div>
  );
};

export default TranscriptionDisplay;
