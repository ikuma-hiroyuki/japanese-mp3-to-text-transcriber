
import React from 'react';
import { PlusIcon, XIcon, AudioFileIcon, SparklesIcon } from './Icons';
import { TranscriptionJob } from '../App';


interface TabManagerProps {
  jobs: TranscriptionJob[];
  activeJobId: string | null;
  onSelectTab: (id: string) => void;
  onAddTab: () => void;
  onCloseTab: (id: string) => void;
}

const TabManager: React.FC<TabManagerProps> = ({ jobs, activeJobId, onSelectTab, onAddTab, onCloseTab }) => {
  const getTabName = (job: TranscriptionJob, index: number) => {
    if (job.fileName !== 'New Job') {
        return job.fileName;
    }
    return `Transcription ${index + 1}`;
  }

  return (
    <div className="flex items-center border-b border-gray-700 flex-shrink-0 pl-2">
      <div className="flex-grow flex items-stretch space-x-1 overflow-x-auto h-full">
        {jobs.map((job, index) => (
          <div
            key={job.id}
            onClick={() => onSelectTab(job.id)}
            className={`flex items-center gap-2 pl-3 pr-2 py-2.5 border-t-2 transition-all duration-200 cursor-pointer relative group
              ${
                activeJobId === job.id
                  ? 'border-blue-400 text-white bg-gray-800/60'
                  : 'border-transparent text-gray-400 hover:bg-gray-800/40 hover:text-gray-200'
              }`}
            aria-current={activeJobId === job.id ? 'page' : undefined}
          >
            {job.isProcessing ? (
                <SparklesIcon className="w-4 h-4 flex-shrink-0 text-blue-400 animate-pulse" />
            ) : (
                <AudioFileIcon className="w-4 h-4 flex-shrink-0" />
            )}
            
            <span className="truncate max-w-[150px] text-sm font-medium">{getTabName(job, index)}</span>
            
            <button
              onClick={(e) => {
                e.stopPropagation(); // prevent tab selection when closing
                onCloseTab(job.id);
              }}
              className="ml-2 p-0.5 rounded-full hover:bg-gray-600/50 text-gray-500 hover:text-gray-200 transition-colors opacity-0 group-hover:opacity-100"
              aria-label={`Close tab for ${job.fileName || 'new job'}`}
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="pl-2 border-l border-gray-700">
        <button
          onClick={onAddTab}
          className="flex items-center justify-center h-full px-3 text-gray-400 hover:bg-gray-700 hover:text-gray-200 transition-colors"
          aria-label="Add new transcription job"
        >
          <PlusIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

export default TabManager;
