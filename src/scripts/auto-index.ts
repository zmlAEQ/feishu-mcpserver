/**
 * Auto Index Script
 *
 * Goal: For a given Bitable (appToken + tableId), read records,
 * fetch corresponding FeiShu document content using the unified
 * document service, and generate suggested metadata:
 * - docType (spec/report/summary/postmortem)
 * - project name
 * - short summary
 * - tags
 *
 * The script prints JSON lines to stdout instead of writing back
 * to Bitable, so it is safe to run and easy to integrate with
 * external tools (or manual review).
 *
 * LLM integration is optional and controlled via environment vars:
 * - LLM_API_BASE (default: https://api.openai.com/v1)
 * - LLM_API_KEY  (required when using OpenAI-compatible endpoints)
 * - LLM_MODEL    (default: gpt-4.1-mini)
 */

import type { ApiClientConfig } from '@/client/types.js';
import { API_ENDPOINT } from '@/consts/index.js';
import logger from '@/logger/index.js';
import { UnifiedDocumentService } from '@/services/documents/unified-document-service.js';
import { SheetService } from '@/services/sheets/sheet-service.js';
import axios from 'axios';
import { config as loadEnv } from 'dotenv';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

loadEnv();

interface CliArgs {
  appToken: string;
  tableId: string;
  viewId?: string;
  pageSize?: number;
}

interface SuggestedIndex {
  recordId?: string;
  docType: string;
  project?: string;
  summary: string;
  tags: string[];
}

async function createServices() {
  const appId = process.env.FEISHU_APP_ID;
  const appSecret = process.env.FEISHU_APP_SECRET;

  if (!appId || !appSecret) {
    // eslint-disable-next-line no-console
    console.error(
      'FEISHU_APP_ID and FEISHU_APP_SECRET are required in environment variables.',
    );
    process.exit(1);
  }

  const apiConfig: ApiClientConfig = {
    appId,
    appSecret,
    apiEndpoint: API_ENDPOINT,
    logger,
  };

  return {
    unifiedDocuments: new UnifiedDocumentService(apiConfig),
    sheets: new SheetService(apiConfig),
  };
}

/**
 * Call an OpenAI-compatible chat completion API to classify
 * and summarize a document.
 */
async function callLLM(content: string): Promise<SuggestedIndex | null> {
  const apiKey = process.env.LLM_API_KEY;
  const apiBase = process.env.LLM_API_BASE || 'https://api.openai.com/v1';
  const model = process.env.LLM_MODEL || 'gpt-4.1-mini';

  if (!apiKey) {
    // eslint-disable-next-line no-console
    console.warn(
      'LLM_API_KEY is not set. Skipping classification/summary and returning null.',
    );
    return null;
  }

  const systemPrompt =
    'You are a classifier and summarizer for FeiShu project documentation. Output strict JSON only.';

  const userPrompt = `请阅读下面的文档内容，并输出一个 JSON 对象，字段为：
- "docType": 四选一，"spec"（需求规格书/PRD）、"report"（分析报告/研究报告）、"summary"（简单总结）、"postmortem"（Bug复盘/事故复盘）
- "project": 文中主要涉及的项目/产品名称，如果没有就用空字符串
- "summary": 100～200字左右的中文摘要，只基于文档事实
- "tags": 一个字符串数组，用3～6个简短标签概括该文档（例如 ["Alpha", "登录", "Bug"]）

不要添加其他字段，不要加注释，不要输出多段 JSON。

文档内容如下：
"""${content.slice(0, 8000)}"""`;

  try {
    const response = await axios.post(
      `${apiBase}/chat/completions`,
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    const raw = response.data?.choices?.[0]?.message?.content;
    if (!raw || typeof raw !== 'string') {
      // eslint-disable-next-line no-console
      console.warn('LLM returned empty content, skipping.');
      return null;
    }

    const parsed = JSON.parse(raw) as {
      docType?: string;
      project?: string;
      summary?: string;
      tags?: string[];
    };

    if (!parsed.summary || !parsed.docType) {
      // eslint-disable-next-line no-console
      console.warn('LLM result missing docType or summary, skipping.');
      return null;
    }

    return {
      docType: parsed.docType,
      project: parsed.project || '',
      summary: parsed.summary,
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.filter((tag) => typeof tag === 'string')
        : [],
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('LLM request failed:', error);
    return null;
  }
}

async function main() {
  const argv = (await yargs(hideBin(process.argv))
    .option('appToken', {
      type: 'string',
      demandOption: true,
      describe: 'Bitable appToken (base ID)',
    })
    .option('tableId', {
      type: 'string',
      demandOption: true,
      describe: 'Bitable tableId',
    })
    .option('viewId', {
      type: 'string',
      describe: 'Optional viewId to limit the scan',
    })
    .option('pageSize', {
      type: 'number',
      describe: 'Number of records to scan per page',
      default: 10,
    })
    .help()
    .parse()) as unknown as CliArgs;

  const { unifiedDocuments, sheets } = await createServices();

  const { appToken, tableId, viewId, pageSize } = argv;

  const recordsList = await sheets.getRecordsList(appToken, tableId, {
    viewId,
    pageSize,
  });

  // eslint-disable-next-line no-console
  console.log(
    `Scanned ${recordsList.records.length} records from table ${tableId}.`,
  );

  for (const record of recordsList.records) {
    const fields = record.fields ?? {};
    const titleKey = '文档标题';
    const docTypeKey = '文档类型';
    const linkKey = '文档链接';
    const summaryKey = '智能摘要';

    const title =
      typeof fields[titleKey] === 'string'
        ? (fields[titleKey] as string)
        : undefined;
    const existingDocType =
      typeof fields[docTypeKey] === 'string'
        ? (fields[docTypeKey] as string)
        : undefined;
    const existingSummary =
      typeof fields[summaryKey] === 'string'
        ? (fields[summaryKey] as string)
        : undefined;
    const link =
      typeof fields[linkKey] === 'string'
        ? (fields[linkKey] as string)
        : undefined;

    if (!link) {
      // eslint-disable-next-line no-console
      console.warn(
        `Record ${record.id} has no 文档链接, skipping classification.`,
      );
      continue;
    }

    const unifiedDoc = await unifiedDocuments.getContent({
      type: existingDocType || 'wiki',
      url: link,
      title,
    });

    const suggestion = await callLLM(unifiedDoc.content);
    if (!suggestion) continue;

    const output: SuggestedIndex = {
      recordId: record.id,
      docType: suggestion.docType,
      project: suggestion.project,
      summary: suggestion.summary,
      tags: suggestion.tags,
    };

    // 当前仅打印 JSON，方便人工导入或后续脚本写回多维表
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(output, null, 2));

    // 如果未来要自动写回，可在此处调用 SheetService.addRecord 或新增 updateRecord 能力。
  }
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('auto-index script failed:', error);
  process.exit(1);
});
