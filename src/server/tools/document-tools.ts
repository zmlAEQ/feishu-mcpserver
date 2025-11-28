import {
  TOOL_GET_DOCUMENT,
  TOOL_GET_DOCUMENT_RAW,
  TOOL_GET_DOCUMENT_UNIFIED,
} from '@/consts/index.js';
import { FeiShuApiError } from '@/services/error.js';
/**
 * Document Tools
 *
 * Defines MCP tools for FeiShu document operations.
 */
import { z } from 'zod';
import type { ToolRegistryParams } from './index.js';

/**
 * Register document tools with the MCP server
 *
 * @param params - Tool registration parameters
 */
export function registerDocumentTools(params: ToolRegistryParams): void {
  const { server, services, logger } = params;

  // Get document raw content
  server.tool(
    TOOL_GET_DOCUMENT_RAW,
    'Retrieve raw content from a FeiShu document by ID',
    {
      docId: z
        .string()
        .describe(
          'The document ID of the FeiShu file to fetch, typically found in a URL like feishu.cn/wiki/<documentId>...',
        ),
    },
    async ({ docId }) => {
      try {
        logger.info(`Reading FeiShu document ${docId}`);
        const content = await services.documents.getDocumentContent(docId);

        return {
          content: [{ type: 'text' as const, text: content }],
        };
      } catch (error) {
        // Create appropriate error message based on error type
        let errorMessage: string;

        if (error instanceof FeiShuApiError) {
          // Handle specific FeiShu API errors
          logger.error(
            `FeiShu API Error (${error.code || 'unknown'}): ${error.message}`,
          );
          errorMessage = `FeiShu API Error: ${error.message}`;
        } else {
          // Handle generic errors
          logger.error(`Failed to fetch document ${docId}:`, error);
          errorMessage = `Error fetching document: ${error instanceof Error ? error.message : String(error)}`;
        }

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get document metadata
  server.tool(
    TOOL_GET_DOCUMENT,
    'Retrieve metadata for a FeiShu document',
    {
      docId: z.string().describe('The document ID to get information about'),
    },
    async ({ docId }) => {
      try {
        logger.info(`Getting metadata for document ${docId}`);
        const info = await services.documents.getDocumentInfo(docId);

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(info, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving document info: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get unified document content (supports multiple document types)
  server.tool(
    TOOL_GET_DOCUMENT_UNIFIED,
    'Retrieve content from various types of FeiShu documents (docx/wiki/doc/pdf/other) in a unified format',
    {
      docType: z
        .union([z.string(), z.record(z.unknown())])
        .describe(
          'Document type, or a full record object that contains docType/url/title fields (e.g. item from Bitable search)',
        ),
      token: z
        .string()
        .optional()
        .describe(
          'Optional document token or ID. For docx/wiki/doc types, either token or url (from which token can be parsed) should be provided.',
        ),
      url: z
        .string()
        .optional()
        .describe(
          'Original document URL. Used for token extraction (if needed) and for user reference.',
        ),
      title: z
        .string()
        .optional()
        .describe('Optional document title used in metadata.'),
    },
    async ({ docType, token, url, title }) => {
      try {
        // docType may be a simple string ("wiki") or an object (the full item).
        // We normalize it here so that Dify can pass the whole item directly.
        let resolvedType: string | undefined;
        let resolvedToken = token;
        let resolvedUrl = url;
        let resolvedTitle = title;

        const normalizeFromObject = (obj: Record<string, unknown>) => {
          if (typeof obj.docType === 'string') {
            resolvedType = obj.docType;
          }

          if (!resolvedToken && typeof obj.token === 'string') {
            resolvedToken = obj.token;
          }

          if (!resolvedUrl) {
            if (typeof obj.url === 'string') {
              resolvedUrl = obj.url;
            } else if (typeof obj.link === 'string') {
              resolvedUrl = obj.link;
            }
          }

          if (!resolvedTitle && typeof obj.title === 'string') {
            resolvedTitle = obj.title;
          }
        };

        if (docType && typeof docType === 'object') {
          normalizeFromObject(docType as Record<string, unknown>);
        } else if (typeof docType === 'string') {
          const trimmed = docType.trim();

          // Some clients (including Dify) may serialize the whole item as JSON string.
          // Try to parse it and extract docType/url/title/token if possible.
          if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
            try {
              const parsed = JSON.parse(trimmed) as Record<string, unknown>;
              normalizeFromObject(parsed);
            } catch {
              resolvedType = docType;
            }
          } else {
            resolvedType = docType;
          }
        }

        logger.info(
          `Reading unified FeiShu document. Type: ${resolvedType ?? String(docType)}, token: ${resolvedToken ?? 'N/A'}`,
        );

        const document = await services.unifiedDocuments.getContent({
          type: resolvedType ?? String(docType),
          token: resolvedToken,
          url: resolvedUrl,
          title: resolvedTitle,
        });

        return {
          content: [{ type: 'text' as const, text: document.content }],
        };
      } catch (error) {
        let errorMessage: string;

        if (error instanceof FeiShuApiError) {
          logger.error(
            `FeiShu API Error (${error.code || 'unknown'}) in unified document tool: ${error.message}`,
          );
          errorMessage = `FeiShu API Error: ${error.message}`;
        } else {
          logger.error('Failed to fetch unified document content:', error);
          errorMessage = `Error fetching unified document content: ${error instanceof Error ? error.message : String(error)}`;
        }

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );
}
