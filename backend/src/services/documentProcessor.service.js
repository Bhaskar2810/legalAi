import path from 'path';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const extractTextFromBuffer = async (buffer, mimeType, fileName = '') => {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, 'Uploaded file is empty');
  }

  const ext = path.extname(fileName).toLowerCase();

  if (mimeType === 'application/pdf' || ext === '.pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return (result?.text || '').trim();
    } catch (error) {
      throw new ApiError(422, `Failed to extract text from PDF: ${error.message}`);
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === '.docx'
  ) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return (result?.value || '').trim();
    } catch (error) {
      throw new ApiError(422, `Failed to extract text from DOCX: ${error.message}`);
    }
  }

  throw new ApiError(400, 'Unsupported file type. Only PDF and DOCX are allowed.');
};

export const splitDocumentText = async (text) => {
  const cleanText = (text || '').trim();
  if (!cleanText) {
    return [];
  }

  // Approximate ~4 characters per token for configurable token targets (800 tokens ~= 3200 chars)
  const chunkSizeChars = Math.max(400, env.ragChunkSize * 4);
  const chunkOverlapChars = Math.max(0, Math.min(chunkSizeChars - 100, env.ragChunkOverlap * 4));

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: chunkSizeChars,
    chunkOverlap: chunkOverlapChars,
  });

  return splitter.splitText(cleanText);
};
