// --- WAV encoding helpers ---

function writeString(view: DataView, offset: number, string: string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}

function floatTo16BitPCM(output: DataView, offset: number, input: Float32Array) {
    for (let i = 0; i < input.length; i++, offset += 2) {
        const s = Math.max(-1, Math.min(1, input[i]));
        output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
}

function encodeWAV(samples: Float32Array, sampleRate: number): ArrayBuffer {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);
    floatTo16BitPCM(view, 44, samples);

    return buffer;
}

function audioBufferToMonoFloat32Array(audioBuffer: AudioBuffer): Float32Array {
  if (audioBuffer.numberOfChannels === 1) {
    return audioBuffer.getChannelData(0);
  }

  // This fallback is for safety but shouldn't be needed if resampling to mono is done first.
  const numChannels = audioBuffer.numberOfChannels;
  const numFrames = audioBuffer.length;
  const monoArray = new Float32Array(numFrames);
  
  for (let i = 0; i < numChannels; i++) {
    const channelData = audioBuffer.getChannelData(i);
    for (let j = 0; j < numFrames; j++) {
      monoArray[j] += channelData[j] / numChannels;
    }
  }
  
  return monoArray;
}

function bufferToWavBlob(buffer: AudioBuffer): Blob {
    const monoSamples = audioBufferToMonoFloat32Array(buffer);
    const wavBuffer = encodeWAV(monoSamples, buffer.sampleRate);
    return new Blob([wavBuffer], { type: 'audio/wav' });
}

// --- Resampling and Main chunking function ---

/**
 * Resamples an AudioBuffer to a target sample rate and converts it to mono.
 * This is crucial for meeting the Gemini API's audio requirements.
 * @param audioBuffer The original AudioBuffer.
 * @param targetSampleRate The sample rate to resample to (e.g., 16000).
 * @returns A promise that resolves with the resampled, mono AudioBuffer.
 */
async function resampleAndConvertToMono(audioBuffer: AudioBuffer, targetSampleRate: number): Promise<AudioBuffer> {
    const duration = audioBuffer.duration;
    const offlineContext = new OfflineAudioContext(
        1, // Number of channels (mono)
        duration * targetSampleRate,
        targetSampleRate
    );
    
    const bufferSource = offlineContext.createBufferSource();
    bufferSource.buffer = audioBuffer;
    
    bufferSource.connect(offlineContext.destination);
    bufferSource.start(0);
    
    const resampledBuffer = await offlineContext.startRendering();
    return resampledBuffer;
}


export async function chunkAudio(file: File, chunkDurationSeconds: number): Promise<Blob[]> {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const arrayBuffer = await file.arrayBuffer();
    const decodedBuffer = await audioContext.decodeAudioData(arrayBuffer);

    // Resample the entire audio to 16kHz mono to meet Gemini API requirements.
    const targetSampleRate = 16000;
    const resampledBuffer = await resampleAndConvertToMono(decodedBuffer, targetSampleRate);

    const { duration, sampleRate, numberOfChannels } = resampledBuffer;
    const chunks: Blob[] = [];
    const numChunks = Math.ceil(duration / chunkDurationSeconds);
    
    if (numChunks === 0 && duration > 0) {
        // Handle very short files that might not form a full chunk
        chunks.push(bufferToWavBlob(resampledBuffer));
    } else {
        for (let i = 0; i < numChunks; i++) {
            const startTime = i * chunkDurationSeconds;
            const endTime = Math.min(startTime + chunkDurationSeconds, duration);
            
            const startFrame = Math.floor(startTime * sampleRate);
            const endFrame = Math.floor(endTime * sampleRate);
            const chunkLength = endFrame - startFrame;
    
            if (chunkLength <= 0) continue;
    
            const chunkBuffer = audioContext.createBuffer(
                numberOfChannels,
                chunkLength,
                sampleRate
            );
    
            const channelData = resampledBuffer.getChannelData(0);
            const chunkChannelData = chunkBuffer.getChannelData(0);
            chunkChannelData.set(channelData.subarray(startFrame, endFrame));
    
            const wavBlob = bufferToWavBlob(chunkBuffer);
            chunks.push(wavBlob);
        }
    }
    
    await audioContext.close();
    return chunks;
}