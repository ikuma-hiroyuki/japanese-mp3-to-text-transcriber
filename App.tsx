
import React, { useState, useCallback, useEffect } from 'react';
import { processAudioTranscription } from './services/geminiService';
import FileUpload from './components/FileUpload';
import TranscriptionDisplay from './components/TranscriptionDisplay';
import TabManager from './components/TabManager';
import { SparklesIcon } from './components/Icons';

// Define the state for a single transcription job
export interface TranscriptionJob {
  id: string;
  file: File | null;
  fileName: string;
  transcribedText: string;
  isProcessing: boolean;
  processStatus: string;
  processProgress: number;
  error: string;
  transcriptionTokens: number | null;
  alignmentTokens: number | null;
  speakerIdMode: boolean;
}

const createNewJob = (): TranscriptionJob => ({
  id: Date.now().toString() + Math.random().toString(), // More unique ID
  file: null,
  fileName: "New Job",
  transcribedText: '',
  isProcessing: false,
  processStatus: '',
  processProgress: 0,
  error: '',
  transcriptionTokens: null,
  alignmentTokens: null,
  speakerIdMode: false,
});

const App: React.FC = () => {
  const [jobs, setJobs] = useState<TranscriptionJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [transcriptionModel, setTranscriptionModel] = useState<string>('gemini-2.5-flash');
  const [alignmentModel, setAlignmentModel] = useState<string>('gemini-2.5-flash');

  const availableModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];


  // Initialize with one job on first load
  useEffect(() => {
    if (jobs.length === 0) {
      const initialJob = createNewJob();
      setJobs([initialJob]);
      setActiveJobId(initialJob.id);
    }
  }, [jobs.length]);

  // Request notification permission on initial load
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const activeJob = jobs.find(job => job.id === activeJobId);

  const handleUpdateJob = useCallback((id: string, update: Partial<Omit<TranscriptionJob, 'id'>>) => {
    setJobs(currentJobs =>
      currentJobs.map(job => (job.id === id ? { ...job, ...update } : job))
    );
  }, []);

  const handleAddJob = () => {
    const newJob = createNewJob();
    setJobs(prevJobs => [...prevJobs, newJob]);
    setActiveJobId(newJob.id);
  };

  const handleCloseJob = (idToClose: string) => {
    const jobIndex = jobs.findIndex(job => job.id === idToClose);
    if (jobIndex === -1) return;

    const newJobs = jobs.filter(job => job.id !== idToClose);

    if (newJobs.length === 0) {
      const newJob = createNewJob();
      setJobs([newJob]);
      setActiveJobId(newJob.id);
    } else {
      setJobs(newJobs);
      if (activeJobId === idToClose) {
        const newActiveIndex = Math.max(0, jobIndex - 1);
        setActiveJobId(newJobs[newActiveIndex].id);
      }
    }
  };

  const handleFilesSelect = (selectedFiles: FileList | null) => {
    if (!activeJobId || !selectedFiles || selectedFiles.length === 0) {
        return;
    }

    const validFiles = Array.from(selectedFiles).filter(file => file.type === 'audio/mpeg');

    if (validFiles.length === 0) {
        handleUpdateJob(activeJobId, {
            error: 'No valid MP3 files selected. Please upload MP3 files only.',
            file: null,
        });
        return;
    }
    
    const filesToProcess = [...validFiles];
    const firstFile = filesToProcess.shift()!;
    
    const newJobsToAdd: TranscriptionJob[] = filesToProcess.map(file => {
        const newJob = createNewJob();
        return {
            ...newJob,
            file: file,
            fileName: file.name,
            error: '',
        };
    });
    
    setJobs(currentJobs => {
        const updatedJobs = currentJobs.map(job => 
            job.id === activeJobId 
            ? { 
                ...job,
                file: firstFile,
                fileName: firstFile.name,
                transcribedText: '',
                error: '',
                processStatus: '',
                processProgress: 0,
                isProcessing: false,
                transcriptionTokens: null,
                alignmentTokens: null,
              }
            : job
        );
        return [...updatedJobs, ...newJobsToAdd];
    });

    if (newJobsToAdd.length > 0) {
        setActiveJobId(newJobsToAdd[newJobsToAdd.length - 1].id);
    }
  };

  const handleTranscribe = useCallback(async () => {
    if (!activeJob || !activeJob.file) {
        if(activeJob) {
           handleUpdateJob(activeJob.id, { error: 'Please select a file first.' });
        }
      return;
    }

    const currentJobId = activeJob.id;
    const currentFileName = activeJob.file.name; // Capture for notification

    handleUpdateJob(currentJobId, {
      isProcessing: true,
      error: '',
      transcribedText: '',
      transcriptionTokens: null,
      alignmentTokens: null,
    });

    const handleProgress = (status: { step: string; progress: number }) => {
      handleUpdateJob(currentJobId, {
        processStatus: status.step,
        processProgress: status.progress,
      });
    };

    try {
      const { finalTranscription, transcriptionTokens, alignmentTokens } = await processAudioTranscription(
        activeJob.file, 
        handleProgress, 
        transcriptionModel,
        alignmentModel,
        activeJob.speakerIdMode
      );
      
      handleUpdateJob(currentJobId, {
          transcribedText: finalTranscription,
          transcriptionTokens,
          alignmentTokens,
          isProcessing: false
      });
      
      // Send notification on success if permission is granted and tab is not active
      if (Notification.permission === 'granted' && document.hidden) {
          new Notification('Transcription Complete!', {
              body: `Your file "${currentFileName}" has been successfully transcribed.`,
          });
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred during file processing.';
      handleUpdateJob(currentJobId, {
        error: `Error: ${errorMessage}`,
        isProcessing: false
      });
    }
  }, [activeJob, handleUpdateJob, transcriptionModel, alignmentModel]);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-4xl mx-auto flex flex-col h-[95vh] max-h-[1000px]">
        <header className="text-center mb-6 flex-shrink-0">
          <div className="flex items-center justify-center gap-3 mb-2">
            <SparklesIcon className="w-8 h-8 text-blue-400" />
            <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300">
              Audio Scribe
            </h1>
          </div>
          <p className="text-lg text-gray-400">
            Transcribe multiple Japanese audio files concurrently.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
             <div>
                <label htmlFor="transcription-model" className="block text-sm font-medium text-gray-400 text-left">Transcription Model</label>
                <select
                    id="transcription-model"
                    value={transcriptionModel}
                    onChange={(e) => setTranscriptionModel(e.target.value)}
                    className="mt-1 block w-full pl-3 pr-10 py-2 text-base bg-gray-700 border-gray-600 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md text-gray-200"
                    aria-label="Select transcription model"
                >
                    {availableModels.map(model => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
            </div>
            <div>
                <label htmlFor="alignment-model" className="block text-sm font-medium text-gray-400 text-left">Alignment Model</label>
                <select
                    id="alignment-model"
                    value={alignmentModel}
                    onChange={(e) => setAlignmentModel(e.target.value)}
                    className="mt-1 block w-full pl-3 pr-10 py-2 text-base bg-gray-700 border-gray-600 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md text-gray-200"
                    aria-label="Select alignment model"
                >
                    {availableModels.map(model => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
            </div>
          </div>
        </header>

        <div className="flex flex-col flex-grow bg-gray-800/50 backdrop-blur-sm rounded-2xl shadow-2xl shadow-blue-500/10 border border-gray-700 overflow-hidden">
            <TabManager
              jobs={jobs}
              activeJobId={activeJobId}
              onSelectTab={setActiveJobId}
              onAddTab={handleAddJob}
              onCloseTab={handleCloseJob}
            />
            
            <main className="flex-grow p-6 sm:p-8 overflow-y-auto">
              {activeJob ? (
                <div className="space-y-6">
                  <FileUpload onFilesSelect={handleFilesSelect} file={activeJob.file} />
                  
                  <div className="flex items-center justify-center gap-4 pt-2">
                      <label htmlFor="speaker-id-toggle" className="text-gray-300 font-medium cursor-pointer">Identify Speakers</label>
                      <button
                          type="button"
                          className={`${
                              activeJob.speakerIdMode ? 'bg-blue-500' : 'bg-gray-600'
                          } relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900`}
                          role="switch"
                          aria-checked={activeJob.speakerIdMode}
                          onClick={() => handleUpdateJob(activeJob.id, { speakerIdMode: !activeJob.speakerIdMode })}
                          id="speaker-id-toggle"
                          disabled={activeJob.isProcessing}
                      >
                          <span className="sr-only">Identify Speakers</span>
                          <span
                              aria-hidden="true"
                              className={`${
                                  activeJob.speakerIdMode ? 'translate-x-5' : 'translate-x-0'
                              } pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
                          />
                      </button>
                  </div>
                  
                  <div className="flex justify-center">
                      <button
                          onClick={handleTranscribe}
                          disabled={!activeJob.file || activeJob.isProcessing}
                          className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-blue-500 to-teal-400 text-white font-bold rounded-lg shadow-lg hover:shadow-blue-500/40 transform hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100 disabled:shadow-none focus:outline-none focus:ring-4 focus:ring-blue-500/50"
                      >
                          {activeJob.isProcessing ? (activeJob.processStatus || 'Processing...') : 'Transcribe Audio'}
                      </button>
                  </div>

                  <TranscriptionDisplay 
                      isProcessing={activeJob.isProcessing}
                      processStatus={activeJob.processStatus}
                      processProgress={activeJob.processProgress}
                      error={activeJob.error} 
                      transcribedText={activeJob.transcribedText} 
                      transcriptionTokens={activeJob.transcriptionTokens}
                      alignmentTokens={activeJob.alignmentTokens}
                      fileName={activeJob.fileName}
                  />
                </div>
              ) : (
                <div className="text-center text-gray-500 h-full flex flex-col justify-center items-center">
                  <p className="text-lg">No active transcription job.</p>
                  <p className="text-sm">Click the '+' button to start a new transcription.</p>
                </div>
              )}
            </main>
        </div>
        
        <footer className="text-center mt-6 text-gray-500 text-sm flex-shrink-0">
          <p>Powered by Gemini API</p>
        </footer>
      </div>
    </div>
  );
};

export default App;
