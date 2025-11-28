import {
  TOOL_ADD_SHEET_RECORD,
  TOOL_GET_SHEET_META,
  TOOL_GET_SHEET_RECORD,
  TOOL_GET_SHEET_RECORDS,
  TOOL_GET_SHEET_TABLES,
  TOOL_GET_SHEET_VIEW,
  TOOL_GET_SHEET_VIEWS,
  TOOL_SEARCH_SHEET_RECORDS,
} from '@/consts/index.js';
/**
 * Sheet Tools
 *
 * Defines MCP tools for FeiShu sheet operations.
 */
import { FeiShuApiError } from '@/services/error.js';
import { z } from 'zod';
import type { ToolRegistryParams } from './index.js';

/**
 * Register sheet tools with the MCP server
 *
 * @param params - Tool registration parameters
 */
export function registerSheetTools(params: ToolRegistryParams): void {
  const { server, services, logger } = params;

  // Get sheet metadata
  server.tool(
    TOOL_GET_SHEET_META,
    'Retrieve metadata for a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable to fetch, typically found in a URL like feishu.cn/base/<appToken>',
        ),
    },
    async ({ appToken }) => {
      try {
        logger.info(`Getting metadata for Bitable ${appToken}`);
        const info = await services.sheets.getSheetMetadata(appToken);

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(info, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving Bitable metadata: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get tables list
  server.tool(
    TOOL_GET_SHEET_TABLES,
    'Retrieve tables list from a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable to fetch tables from, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      pageSize: z
        .number()
        .optional()
        .describe(
          'Number of tables to return per page (default: 20, max: 100)',
        ),
      pageToken: z
        .string()
        .optional()
        .describe('Token for pagination, obtained from previous response'),
    },
    async ({ appToken, pageSize, pageToken }) => {
      try {
        logger.info(`Getting tables list for Bitable ${appToken}`);
        const tablesList = await services.sheets.getTablesList(
          appToken,
          pageSize,
          pageToken,
        );

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(tablesList, null, 2),
            },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving tables list: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get views list
  server.tool(
    TOOL_GET_SHEET_VIEWS,
    'Retrieve views list from a table in a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z.string().describe('The ID of the table to fetch views from'),
      pageSize: z
        .number()
        .optional()
        .describe('Number of views to return per page (default: 20, max: 100)'),
      pageToken: z
        .string()
        .optional()
        .describe('Token for pagination, obtained from previous response'),
    },
    async ({ appToken, tableId, pageSize, pageToken }) => {
      try {
        logger.info(
          `Getting views list for table ${tableId} in Bitable ${appToken}`,
        );
        const viewsList = await services.sheets.getViewsList(
          appToken,
          tableId,
          pageSize,
          pageToken,
        );

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(viewsList, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving views list: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get view details
  server.tool(
    TOOL_GET_SHEET_VIEW,
    'Retrieve details of a specific view from a table in a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z
        .string()
        .describe('The ID of the table that contains the view'),
      viewId: z.string().describe('The ID of the view to retrieve details for'),
    },
    async ({ appToken, tableId, viewId }) => {
      try {
        logger.info(
          `Getting view details for view ${viewId} in table ${tableId} in Bitable ${appToken}`,
        );
        const viewInfo = await services.sheets.getView(
          appToken,
          tableId,
          viewId,
        );

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(viewInfo, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving view details: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get records list
  server.tool(
    TOOL_GET_SHEET_RECORDS,
    'Retrieve records from a table in a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z.string().describe('The ID of the table to fetch records from'),
      viewId: z
        .string()
        .optional()
        .describe('The view ID (optional, uses default view if not specified)'),
      fieldIds: z
        .array(z.string())
        .optional()
        .describe(
          'List of field IDs to include (optional, returns all fields if not specified)',
        ),
      filter: z
        .string()
        .optional()
        .describe('Filter condition in FQL format (optional)'),
      sort: z
        .string()
        .optional()
        .describe('Sort condition in JSON format (optional)'),
      pageSize: z
        .number()
        .optional()
        .describe(
          'Number of records to return per page (default: 20, max: 100)',
        ),
      pageToken: z
        .string()
        .optional()
        .describe('Token for pagination, obtained from previous response'),
    },
    async ({
      appToken,
      tableId,
      viewId,
      fieldIds,
      filter,
      sort,
      pageSize,
      pageToken,
    }) => {
      try {
        logger.info(
          `Getting records list for table ${tableId} in Bitable ${appToken}`,
        );
        const recordsList = await services.sheets.getRecordsList(
          appToken,
          tableId,
          viewId,
          fieldIds,
          filter,
          sort,
          pageSize,
          pageToken,
        );

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(recordsList, null, 2),
            },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving records list: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Get single record
  server.tool(
    TOOL_GET_SHEET_RECORD,
    'Retrieve a single record from a table in a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z
        .string()
        .describe('The ID of the table that contains the record'),
      recordId: z.string().describe('The ID of the record to retrieve'),
      fieldIds: z
        .array(z.string())
        .optional()
        .describe(
          'List of field IDs to include (optional, returns all fields if not specified)',
        ),
    },
    async ({ appToken, tableId, recordId, fieldIds }) => {
      try {
        logger.info(
          `Getting record ${recordId} from table ${tableId} in Bitable ${appToken}`,
        );
        const record = await services.sheets.getRecord(
          appToken,
          tableId,
          recordId,
          fieldIds,
        );

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(record, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error retrieving record: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Add a new record
  server.tool(
    TOOL_ADD_SHEET_RECORD,
    'Add a new record to a FeiShu Bitable (Sheet)',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z
        .string()
        .describe('The ID of the table where the record will be inserted'),
      fields: z
        .record(z.unknown())
        .describe(
          'Key-value pairs for the record fields (keys must match column names or field IDs)',
        ),
    },
    async ({ appToken, tableId, fields }) => {
      try {
        logger.info(`Adding record to table ${tableId} in Bitable ${appToken}`);
        const record = await services.sheets.addRecord(
          appToken,
          tableId,
          fields,
        );

        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(record, null, 2) },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error adding record: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );

  // Search records by query across specific columns
  server.tool(
    TOOL_SEARCH_SHEET_RECORDS,
    'Search Bitable records by query in "智能摘要" and "文档标题" columns and return matched document entries',
    {
      appToken: z
        .string()
        .describe(
          'The base ID of the FeiShu Bitable, typically found in a URL like feishu.cn/base/<appToken>',
        ),
      tableId: z.string().describe('The ID of the table to search within'),
      query: z
        .string()
        .describe('Keyword to fuzzy-match against 智能摘要 and 文档标题'),
      viewId: z
        .string()
        .optional()
        .describe('Optional view ID to scope the search'),
      pageSize: z
        .number()
        .optional()
        .describe(
          'Number of records to return per page (default: 20, max: 100)',
        ),
    },
    async ({ appToken, tableId, query, viewId, pageSize }) => {
      try {
        logger.info(
          `Searching records in table ${tableId} (Bitable ${appToken}) for query "${query}"`,
        );
        const recordsList = await services.sheets.searchRecords(
          appToken,
          tableId,
          query,
          { viewId, pageSize },
        );

        const items = recordsList.records.map((record) => {
          const fields = record.fields ?? {};

          const titleKey = '文档标题';
          const projectNameKey = '项目名称';
          const docTypeKey = '文档类型';
          const summaryKey = '智能摘要';
          const linkKey = '文档链接';

          const titleField = fields[titleKey];
          const projectNameField = fields[projectNameKey];
          const docTypeField = fields[docTypeKey];
          const summaryField = fields[summaryKey];
          const linkField = fields[linkKey];

          let link: string | undefined;

          if (typeof linkField === 'string') {
            link = linkField;
          } else if (Array.isArray(linkField)) {
            const firstLink = linkField
              .map((item) => {
                if (typeof item === 'string') return item;
                if (item && typeof item === 'object' && 'link' in item) {
                  return (item as { link?: string }).link;
                }
                return null;
              })
              .find((val) => typeof val === 'string');
            if (firstLink) {
              link = firstLink;
            }
          } else if (
            linkField &&
            typeof linkField === 'object' &&
            'link' in linkField
          ) {
            const maybeLink = (linkField as { link?: string }).link;
            if (maybeLink) {
              link = maybeLink;
            }
          }

          const title = typeof titleField === 'string' ? titleField : undefined;
          const projectName =
            typeof projectNameField === 'string' ? projectNameField : undefined;
          const docType =
            typeof docTypeField === 'string'
              ? docTypeField.toLowerCase()
              : undefined;
          const summary =
            typeof summaryField === 'string' ? summaryField : undefined;

          return {
            recordId: record.id,
            title,
            projectName,
            docType,
            link,
            summary,
            fields,
          };
        });

        const links = items
          .map((item) => item.link)
          .filter((link): link is string => Boolean(link));

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(
                {
                  query,
                  matchedCount: recordsList.records.length,
                  documentLinks: links,
                  items,
                },
                null,
                2,
              ),
            },
          ],
        };
      } catch (error) {
        const errorMessage =
          error instanceof FeiShuApiError
            ? `FeiShu API Error: ${error.message}`
            : `Error searching records: ${error}`;

        logger.error(errorMessage);

        return {
          content: [{ type: 'text' as const, text: errorMessage }],
        };
      }
    },
  );
}
