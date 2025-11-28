/**
 * Documents Service BO Types
 */

/**
 * Document content in business object format
 */
export interface DocumentContentBO {
  content: string;
}

/**
 * Document info in business object format
 */
export interface DocumentInfoBO {
  id: string;
  revisionId: number;
  title: string;
}

/**
 * Unified document content structure for RAG
 */
export interface UnifiedDocumentContentBO {
  /**
   * Document identifier (document ID, file token, or URL hash)
   */
  id: string;
  /**
   * Document type (docx/wiki/doc/pdf/record/other)
   */
  type: string;
  /**
   * Optional document title
   */
  title?: string;
  /**
   * Plain text content for RAG
   */
  content: string;
  /**
   * Additional metadata, such as source URL, project info, etc.
   */
  meta?: Record<string, unknown>;
}
