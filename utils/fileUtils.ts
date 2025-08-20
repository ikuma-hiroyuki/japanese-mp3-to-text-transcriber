
export const toBase64 = (file: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.readAsDataURL(file);
    
    reader.onload = () => {
      const result = reader.result as string;
      // The result includes a data URL prefix (e.g., "data:audio/mpeg;base64,").
      // We need to remove this prefix to get the pure base64 string.
      const base64 = result.split(',')[1];
      if (base64) {
        resolve(base64);
      } else {
        reject(new Error("Failed to extract base64 string from file."));
      }
    };
    
    reader.onerror = (error) => {
      reject(error);
    };
  });
};
