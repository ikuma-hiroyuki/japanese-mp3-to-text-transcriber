
import { GoogleGenAI } from "@google/genai";
import { toBase64 } from "../utils/fileUtils";
import { chunkAudio } from "../utils/audioUtils";

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set.");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const CHUNK_DURATION_SECONDS = 120; // 2 minute chunks
const FINALIZE_BATCH_SIZE = 5; // Process 5 chunks at a time for finalization
const MAX_API_RETRIES = 3;
const API_RETRY_DELAY_MS = 5000; // Start with a 5-second delay for retries

/**
 * A simple delay utility to pause execution.
 * @param ms - The number of milliseconds to wait.
 */
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Extracts a detailed error message from a caught error object.
 * @param error - The caught error.
 * @returns A string with the detailed error message.
 */
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    // The Gemini SDK error object can be complex. We try to find the most specific message.
    const anyError = error as any;
    if (anyError.response?.data?.error?.message) {
      return anyError.response.data.error.message;
    }
    
    // The message property might contain a JSON string with details.
    try {
      const parsedMessage = JSON.parse(error.message);
      if (parsedMessage.error?.message) {
        return parsedMessage.error.message;
      }
    } catch (e) {
      // Not a JSON string, so we use the message as is.
    }

    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}


async function transcribeChunk(base64Audio: string, mimeType: string, chunkIndex: number, totalChunks: number, model: string, speakerIdMode: boolean): Promise<{ text: string; tokens: number }> {
  for (let attempt = 1; attempt <= MAX_API_RETRIES; attempt++) {
    try {
      const audioPart = {
        inlineData: { mimeType, data: base64Audio },
      };

      const textPart = {
        text: "Please transcribe the following Japanese audio:",
      };

      const systemInstruction = speakerIdMode 
        ? `You are an expert Japanese transcriber. Your task is to transcribe Japanese audio chunks with high accuracy and identify different speakers.
- This is one part of a larger audio file, so the beginning or end might be cut off.
- Identify each speaker and prefix their dialogue with 'Speaker A,', 'Speaker B,', and so on. Each speaker's turn must be on a new line.
- If you cannot distinguish speakers, use a generic label like 'Speaker,'.
- If a speaker's audio is unclear, indistinct, or sounds like a stuck record repeating the same word/phrase, represent it with the tag [indistinct]. For example: 'Speaker A,[indistinct]'.
- Your output must STRICTLY follow the format 'Speaker X,content' for each line. Do not include any other text, commentary, or markdown.`
        : `You are an expert Japanese transcriber. Your task is to transcribe Japanese audio chunks with high accuracy.
- This is one part of a larger audio file, so the beginning or end might be cut off. Do not make assumptions about the surrounding context.
- Represent filler words like 'えーっと' or 'うん' concisely, or omit them if they don't add semantic value.
- If you encounter audio that is unclear, indistinct, or sounds like a stuck record repeating the same word/phrase, represent it with the tag [indistinct].
- Your output must be ONLY the transcribed text. Do not include any extra commentary, headers, or markdown formatting.`;

      const response = await ai.models.generateContent({
        model,
        contents: { parts: [textPart, audioPart] },
        config: {
            systemInstruction,
        }
      });
      
      return {
          text: response.text,
          tokens: response.usageMetadata?.totalTokenCount ?? 0
      };
    } catch (error) {
      console.error(`Attempt ${attempt} failed for chunk ${chunkIndex + 1}:`, error);
      if (attempt === MAX_API_RETRIES) {
        throw new Error(`[Transcription Chunk ${chunkIndex + 1}/${totalChunks}] ${getErrorMessage(error)}`);
      }
      const backoff = API_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
      console.log(`Retrying chunk ${chunkIndex + 1} in ${backoff}ms...`);
      await delay(backoff);
    }
  }
  // This part should be unreachable if MAX_API_RETRIES > 0
  throw new Error(`Transcription failed for chunk ${chunkIndex + 1} after all retries.`);
}

async function finalizeTranscription(fullText: string, batchIndex: number, totalBatches: number, model: string, speakerIdMode: boolean): Promise<{ text: string; tokens: number }> {
  if (!fullText || !fullText.trim()) {
    return { text: "", tokens: 0 };
  }

  for (let attempt = 1; attempt <= MAX_API_RETRIES; attempt++) {
    try {
      const systemInstruction = speakerIdMode
        ? `You are an expert Japanese proofreader. Your task is to polish a raw transcription that includes speaker labels.
- The user will provide text that may have inconsistent speaker labels (e.g., 'Speaker A, ...', 'Speaker B, ...') and transcription errors.
- Your job is to:
  1. Correct transcription mistakes.
  2. Ensure speaker labels are consistent ('Speaker A', 'Speaker B', etc.).
  3. Remove any spaces between Japanese characters (e.g., "こ ん に ち は" must become "こんにちは").
  4. If a word or short phrase repeats many times in a row within a speaker's turn (e.g., 'からのお金からのお金からのお金'), replace the entire repetitive sequence with the tag [indistinct]. The result should be like 'Speaker B,[indistinct]'.
  5. Ensure each speaker's turn is on a new line, following the format 'Speaker X,content'.
  6. Ensure the final text flows as a coherent Japanese conversation.
- Your output must be ONLY the final, polished Japanese text, strictly adhering to the 'Speaker X,content' format for each line. Do not add any introductory phrases.`
        : `You are an expert Japanese proofreader. Your task is to polish a raw transcription.
- The user will provide text that was transcribed from audio in chunks and may contain errors, unnatural spacing, and awkward phrasing.
- Your job is to:
  1. Correct transcription mistakes.
  2. Remove any spaces between Japanese characters (e.g., "こ ん に ち は" must become "こんにちは").
  3. Format the text for readability by dividing it into blocks. Each block should contain at most 200 full-width characters. Insert a single blank line between each block.
  4. If a word or short phrase repeats many times in a row (e.g., 'からのお金からのお金からのお金'), this likely indicates indistinct audio. Replace the entire sequence of repetitions with the tag [indistinct].
  5. Ensure the final text flows as a coherent Japanese document.
- Your output must be ONLY the final, polished Japanese text. Do not add any introductory phrases like "Here is the polished text:".`;
      
      const contents = `Please proofread and polish the following raw transcription:\n\n---\n${fullText}`;
      
      const response = await ai.models.generateContent({
        model,
        contents: contents,
        config: {
          systemInstruction,
        },
      });

      return {
          text: response.text,
          tokens: response.usageMetadata?.totalTokenCount ?? 0
      };
    } catch (error) {
      console.error(`Attempt ${attempt} failed for finalization batch ${batchIndex + 1}:`, error);
      if (attempt === MAX_API_RETRIES) {
        throw new Error(`[Finalization Batch ${batchIndex + 1}/${totalBatches}] ${getErrorMessage(error)}`);
      }
      const backoff = API_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
      console.log(`Retrying finalization batch ${batchIndex + 1} in ${backoff}ms...`);
      await delay(backoff);
    }
  }
  // This part should be unreachable if MAX_API_RETRIES > 0
  throw new Error(`Finalization failed for batch ${batchIndex + 1} after all retries.`);
}

export const processAudioTranscription = async (
  file: File,
  onProgress: (status: { step: string; progress: number }) => void,
  transcriptionModel: string,
  alignmentModel: string,
  speakerIdMode: boolean
): Promise<{ finalTranscription: string; transcriptionTokens: number; alignmentTokens: number }> => {
  try {
    // 1. Chunking audio
    onProgress({ step: 'Analyzing and chunking audio...', progress: 0 });
    const audioChunks = await chunkAudio(file, CHUNK_DURATION_SECONDS);
    onProgress({ step: 'Audio chunking complete.', progress: 5 });

    // 2. Transcribing each chunk
    const totalChunks = audioChunks.length;
    let transcribedParts: string[] = [];
    let transcriptionTokens = 0;
    let alignmentTokens = 0;
    const transcriptionProgressEnd = 85;

    for (let i = 0; i < totalChunks; i++) {
      const chunk = audioChunks[i];
      const progress = 5 + Math.round(((i + 1) / totalChunks) * (transcriptionProgressEnd - 5));
      onProgress({
        step: `Transcribing chunk ${i + 1} of ${totalChunks}...`,
        progress: progress,
      });
      
      const base64Audio = await toBase64(chunk);
      // The chunks are WAV, so mimeType is 'audio/wav'
      const { text: transcription, tokens } = await transcribeChunk(base64Audio, 'audio/wav', i, totalChunks, transcriptionModel, speakerIdMode);
      transcribedParts.push(transcription);
      transcriptionTokens += tokens;

      // To robustly avoid hitting API rate limits (e.g., 15 RPM), we introduce a delay.
      await delay(8000);
    }
    
    // Filter out any empty results before finalization
    const validTranscribedParts = transcribedParts.filter(p => p && p.trim());
    if (validTranscribedParts.length === 0) {
      onProgress({ step: 'Done!', progress: 100 });
      throw new Error("Could not extract any text from the audio. The file might be silent or in an unsupported format.");
    }

    // 3. Final review and correction in batches to handle long audio files gracefully
    onProgress({ step: 'Finalizing transcription...', progress: transcriptionProgressEnd });
    
    const finalizedBatches: string[] = [];
    const numFinalizeBatches = Math.ceil(validTranscribedParts.length / FINALIZE_BATCH_SIZE);

    for (let i = 0; i < validTranscribedParts.length; i += FINALIZE_BATCH_SIZE) {
        const batchIndex = Math.floor(i / FINALIZE_BATCH_SIZE);
        const progress = transcriptionProgressEnd + Math.round(((batchIndex + 1) / numFinalizeBatches) * (99 - transcriptionProgressEnd));
        onProgress({
            step: `Polishing transcription part ${batchIndex + 1} of ${numFinalizeBatches}...`,
            progress: progress,
        });

        const batch = validTranscribedParts.slice(i, i + FINALIZE_BATCH_SIZE);
        const rawBatchText = batch.join('\n');
        const { text: finalizedBatch, tokens } = await finalizeTranscription(rawBatchText, batchIndex, numFinalizeBatches, alignmentModel, speakerIdMode);
        finalizedBatches.push(finalizedBatch);
        alignmentTokens += tokens;

        // Add a smaller delay between finalization calls if there are multiple batches
        if (numFinalizeBatches > 1) {
            await delay(4000);
        }
    }
    
    const finalTranscription = finalizedBatches.join(speakerIdMode ? '\n' : '\n\n');

    onProgress({ step: 'Done!', progress: 100 });

    return { finalTranscription, transcriptionTokens, alignmentTokens };

  } catch (error) {
    console.error("Error during transcription process:", error);
    const errorMessage = getErrorMessage(error);
    throw new Error(errorMessage);
  }
};