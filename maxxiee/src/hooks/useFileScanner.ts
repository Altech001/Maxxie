import { useState, useCallback } from 'react';
import { toast } from 'sonner';

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  file?: File;
}

export function useFileScanner() {
  const [isScanning, setIsScanning] = useState(false);

  const scanFile = useCallback(async (file: File): Promise<FileValidationResult> => {
    // Basic extension check
    const filename = file.name.toLowerCase();
    if (filename.endsWith('.exe')) {
      return { valid: false, error: 'Executable files (.exe) are not allowed for security reasons.' };
    }

    if (filename.endsWith('.sh') || filename.endsWith('.bat') || filename.endsWith('.cmd')) {
      return { valid: false, error: 'Script files are not allowed for security reasons.' };
    }

    // Size check (e.g., max 50MB)
    const MAX_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return { valid: false, error: `File ${file.name} is too large. Maximum size is 50MB.` };
    }

    // Simulated "deep scan" or future actual virus scan integration
    setIsScanning(true);
    
    try {
      // Simulate scanning delay
      await new Promise(resolve => setTimeout(resolve, 600));
      
      // Additional client-side checks can be added here
      // For example, checking magic bytes for actual file type vs extension
      
      return { valid: true, file };
    } catch (error) {
      return { valid: false, error: 'File scanning failed. Please try again.' };
    } finally {
      setIsScanning(false);
    }
  }, []);

  const scanFiles = useCallback(async (files: File[]): Promise<File[]> => {
    const validFiles: File[] = [];
    
    for (const file of files) {
      const result = await scanFile(file);
      if (result.valid && result.file) {
        validFiles.push(result.file);
      } else {
        toast.error(`Rejected ${file.name}`, { description: result.error });
      }
    }
    
    return validFiles;
  }, [scanFile]);

  return {
    scanFile,
    scanFiles,
    isScanning
  };
}
