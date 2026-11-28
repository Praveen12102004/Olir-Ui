export const MAX_UPLOAD_BYTES_CLIENT = 50 * 1024 * 1024;

export interface ClientFileValidationResult {
  valid: boolean;
  error: string | null;
}

export async function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Unexpected file read result.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('FileReader failed to read header slice.'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

export async function readBlobUint8Array(blob: Blob): Promise<Uint8Array> {
  const buf = await readBlobBuffer(blob);
  return new Uint8Array(buf);
}

export async function validatePdfFileBeforeUpload(
  file: File,
  maxBytes: number = MAX_UPLOAD_BYTES_CLIENT,
): Promise<ClientFileValidationResult> {
  if (file.size <= 0) {
    return { valid: false, error: `"${file.name}" is empty (0 bytes).` };
  }
  if (file.size > maxBytes) {
    const limitMib = (maxBytes / (1024 * 1024)).toFixed(0);
    return {
      valid: false,
      error: `"${file.name}" exceeds the ${limitMib} MiB upload limit.`,
    };
  }
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.pdf')) {
    return {
      valid: false,
      error: `"${file.name}" must be a .pdf document.`,
    };
  }

  try {
    const headSlice = file.slice(0, 1024);
    const buffer = await readBlobBuffer(headSlice);
    const headerText = new TextDecoder('latin1').decode(buffer);
    if (!headerText.includes('%PDF-')) {
      return {
        valid: false,
        error: `"${file.name}" does not have a valid %PDF- file signature.`,
      };
    }
  } catch {
    return {
      valid: false,
      error: `Unable to read file signature for "${file.name}".`,
    };
  }

  return { valid: true, error: null };
}
