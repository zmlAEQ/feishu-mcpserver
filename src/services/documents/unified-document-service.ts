/**
 * Unified Document Service
 *
 * Provides a unified interface for reading different types of FeiShu documents
 * (docx/wiki/doc/pdf/record/other) and returning a standardized content format.
 */

import type { ApiClientConfig } from '@/client/types.js';
import { FeiShuApiError } from '@/services/error.js';
import { DocumentService } from './document-service.js';
import type { UnifiedDocumentContentBO } from './types/index.js';

/**
 * Supported document types for unified reading
 */
type SupportedDocType =
  | 'docx'
  | 'wiki'
  | 'doc'
  | 'pdf'
  | 'record'
  | 'other'
  | string;

/**
 * Input parameters for unified document reading
 */
export interface UnifiedDocumentInput {
  /**
   * Document type, such as docx/wiki/doc/pdf
   */
  type: SupportedDocType;
  /**
   * Optional document token or ID (for docx/wiki/doc/file)
   */
  token?: string;
  /**
   * Optional original URL, used as a fallback identifier or for user reference
   */
  url?: string;
  /**
   * Optional document title
   */
  title?: string;
}

/**
 * UnifiedDocumentService
 *
 * Encapsulates logic for reading different document types
 * and mapping them to a unified content structure.
 */
export class UnifiedDocumentService {
  private documentService: DocumentService;

  constructor(config: ApiClientConfig) {
    this.documentService = new DocumentService(config);
  }

  /**
   * Get unified document content
   *
   * @param input - Document reading parameters
   * @returns Unified document content object
   */
  async getContent(
    input: UnifiedDocumentInput,
  ): Promise<UnifiedDocumentContentBO> {
    const normalizedType = input.type.toLowerCase();
    const title = input.title;
    const url = input.url;

    // Try to extract token from URL when missing
    let token = input.token;
    if (!token && url) {
      const match = url.match(/\/(docx|wiki|doc|file)\/([A-Za-z0-9]+)[/?#]?/);
      if (match) {
        token = match[2];
      }
    }

    // Handle docx/wiki/doc types via existing DocumentService
    if (
      normalizedType === 'docx' ||
      normalizedType === 'wiki' ||
      normalizedType === 'doc'
    ) {
      if (!token) {
        throw new FeiShuApiError(
          'Document token is required for docx/wiki/doc types',
        );
      }

      const content = await this.documentService.getDocumentContent(token);

      return {
        id: token,
        type: normalizedType,
        title,
        content,
        meta: url ? { url } : undefined,
      };
    }

    // For pdf, we keep a placeholder implementation in Phase 0:
    // the PDF link will be included in the content so that it can
    // still participate in RAG, even before full Drive integration.
    if (normalizedType === 'pdf') {
      const id = token ?? url ?? 'unknown-pdf';
      const contentLines: string[] = [];

      contentLines.push(
        '【PDF 文档占位内容】当前 Demo 阶段尚未对 PDF 正文做解析，请参考原文链接。',
      );
      if (url) {
        contentLines.push('');
        contentLines.push(`原文链接：${url}`);
      }

      return {
        id,
        type: normalizedType,
        title,
        content: contentLines.join('\n'),
        meta: url ? { url } : undefined,
      };
    }

    // For record/other types, return a descriptive placeholder
    const fallbackId = token ?? url ?? 'unknown-document';
    const descriptionLines: string[] = [];

    descriptionLines.push(
      `【暂不支持的文档类型】当前类型 "${input.type}" 暂未接入统一读取，请参考原文链接（如有）。`,
    );
    if (url) {
      descriptionLines.push('');
      descriptionLines.push(`原文链接：${url}`);
    }

    return {
      id: fallbackId,
      type: normalizedType,
      title,
      content: descriptionLines.join('\n'),
      meta: url ? { url } : undefined,
    };
  }
}
