import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import checkExtractionCompleteness from '../../shared/checkExtractionCompleteness.ts';
import { isWordFile, extractWordText } from '../../shared/wordDocumentText.ts';
import { buildPlanPrompt, buildSectionPrompt, PLAN_SCHEMA, SECTIONS_SCHEMA } from '../../shared/extractionPrompts.ts';

// The document is extracted in bounded parts instead of one request per file:
// one plan call finds the page count and the real headings, then each part is
// transcribed separately and the parts are merged. A long document therefore
// cannot be cut short by the model's output limit.
const PAGES_PER_CHUNK = 6;
const CHUNKS_PER_WAVE = 3;
const MAX_PAGES = 80;
const MAX_WAVES = 8;
const TEXT_CHARS_PER_CHUNK = 14000;
const MAX_TEXT_CHUNKS = 40;
const CONCURRENCY = 3;

// Per-user rate limit: document-structure extraction is an expensive LLM call.
// Cap at 3 extractions per 10 minutes and 10 per day per user to prevent
// credit abuse.
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const DAILY_LIMIT = 10;
const rateLimiter = new Map();
const dailyLimiter = new Map();

function getTodayKey() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

function checkRateLimit(userId) {
  const now = Date.now();
  const key = `extract-${userId}`;
  const record = rateLimiter.get(key);
  if (!record || now >= record.resetAt) {
    rateLimiter.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    record.count++;
    if (record.count > RATE_LIMIT) {
      const remainingMs = record.resetAt - now;
      return { allowed: false, remainingMs };
    }
  }

  // Daily cap
  const dailyKey = `extract-daily-${userId}`;
  const today = getTodayKey();
  const daily = dailyLimiter.get(dailyKey);
  if (!daily || daily.date !== today) {
    dailyLimiter.set(dailyKey, { date: today, count: 1 });
  } else {
    daily.count++;
    if (daily.count > DAILY_LIMIT) {
      return { allowed: false, remainingMs: null, daily: true };
    }
  }

  return { allowed: true };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimiter.entries()) {
    if (now >= record.resetAt) rateLimiter.delete(key);
  }
  // Clean up stale daily entries from previous days
  const today = getTodayKey();
  for (const [key, record] of dailyLimiter.entries()) {
    if (record.date !== today) dailyLimiter.delete(key);
  }
}, 5 * 60 * 1000);

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function normalizeTitle(title) {
  return String(title || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// A heading that continues from one part to the next is merged into a single
// topic, so the reader never sees the same heading twice.
function mergeParts(parts) {
  const topics = [];
  for (const part of parts) {
    for (const topic of part.topics || []) {
      const title = typeof topic?.title === 'string' ? topic.title.trim() : '';
      const sections = (Array.isArray(topic?.sections) ? topic.sections : [])
        .filter(section => typeof section?.content === 'string' && section.content.trim())
        .map(section => ({ content: section.content.trim() }));
      if (!title || !sections.length) continue;
      const previous = topics[topics.length - 1];
      if (previous && normalizeTitle(previous.title) === normalizeTitle(title)) {
        previous.sections.push(...sections);
      } else {
        topics.push({ title, sections });
      }
    }
  }
  return topics;
}

function splitText(text, maxChars) {
  const paragraphs = text.split(/\n\s*\n/);
  const chunks = [];
  let current = '';
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length + 2 > maxChars) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }
  if (current.trim()) chunks.push(current);
  return (chunks.length ? chunks : [text]).slice(0, MAX_TEXT_CHUNKS);
}

async function planDocument(base44, source) {
  const payload = { prompt: buildPlanPrompt(source), response_json_schema: PLAN_SCHEMA };
  if (source.fileUrl) payload.file_urls = [source.fileUrl];
  const plan = await base44.asServiceRole.integrations.Core.InvokeLLM(payload);
  return {
    title: typeof plan?.title === 'string' ? plan.title : '',
    description: typeof plan?.description === 'string' ? plan.description : '',
    totalPages: Number.isInteger(plan?.totalPages) && plan.totalPages > 0 ? plan.totalPages : 1,
    topics: Array.isArray(plan?.topics) ? plan.topics.filter(topic => topic && typeof topic.title === 'string' && topic.title.trim()) : [],
  };
}

async function extractPart(base44, { fileUrl, sourceText, plan, from, to }) {
  const payload = {
    prompt: buildSectionPrompt({ fileUrl, sourceText, plan, from, to }),
    response_json_schema: SECTIONS_SCHEMA,
  };
  if (fileUrl) payload.file_urls = [fileUrl];
  const part = await base44.asServiceRole.integrations.Core.InvokeLLM(payload);
  return {
    topics: Array.isArray(part?.topics) ? part.topics : [],
    lastPageSeen: Number.isInteger(part?.lastPageSeen) ? part.lastPageSeen : (to || 0),
    hasMorePages: !!part?.hasMorePages,
  };
}

async function extractPdf(base44, sign, plan) {
  const parts = [];
  let limit = Math.min(Math.max(plan.totalPages, 1), MAX_PAGES);
  let nextPage = 1;
  let waves = 0;

  while (waves < MAX_WAVES && nextPage <= limit) {
    const ranges = [];
    for (let i = 0; i < CHUNKS_PER_WAVE; i++) {
      const from = nextPage + i * PAGES_PER_CHUNK;
      if (from > limit) break;
      ranges.push({ from, to: Math.min(from + PAGES_PER_CHUNK - 1, limit) });
    }
    if (!ranges.length) break;

    // Each wave gets its own freshly signed link, so a long run never works
    // against a link that expired halfway through.
    const waveUrl = await sign();
    const wave = await mapLimit(ranges, CONCURRENCY, range => extractPart(base44, {
      fileUrl: waveUrl,
      plan,
      from: range.from,
      to: range.to,
    }));
    parts.push(...wave);

    const lastSeen = Math.max(...wave.map(part => part.lastPageSeen || 0));
    const lastRange = ranges[ranges.length - 1];
    nextPage = Math.max(lastSeen, lastRange.to) + 1;
    if (wave[wave.length - 1].hasMorePages) {
      limit = Math.min(Math.max(limit, nextPage + CHUNKS_PER_WAVE * PAGES_PER_CHUNK), MAX_PAGES);
    }
    waves++;
  }

  return parts;
}

async function extractText(base44, text, plan) {
  const chunks = splitText(text, TEXT_CHARS_PER_CHUNK);
  return await mapLimit(chunks, CONCURRENCY, chunk => extractPart(base44, { sourceText: chunk, plan }));
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { fileUri, fileUrl, fileName } = await req.json();
    const appId = secrets.get('BASE44_APP_ID');
    let analysisUrl;
    if (fileUri !== undefined) {
      const prefix = `mp/private/${appId}/`;
      if (typeof fileUri !== 'string' || fileUri.length > 1000 ||
          !fileUri.startsWith(prefix) || !fileUri.slice(prefix.length) ||
          fileUri.includes('..') || /[?#\\]/.test(fileUri)) {
        return Response.json({ error: 'Invalid uploaded file reference' }, { status: 400 });
      }
    } else {
      if (typeof fileUrl !== 'string' || fileUrl.length > 2000) {
        return Response.json({ error: 'Missing uploaded file' }, { status: 400 });
      }
      let parsedUrl;
      try {
        parsedUrl = new URL(fileUrl);
      } catch {
        return Response.json({ error: 'Invalid fileUrl' }, { status: 400 });
      }
      const appStoragePath = `/api/apps/${appId}/files/mp/public/${appId}/`;
      const mediaStoragePath = `/files/public/${appId}/`;
      const isAppFile = parsedUrl.hostname === 'base44.app' && parsedUrl.pathname.startsWith(appStoragePath);
      const isMediaFile = parsedUrl.hostname === 'media.base44.com' && parsedUrl.pathname.startsWith(mediaStoragePath);
      if (parsedUrl.protocol !== 'https:' || (!isAppFile && !isMediaFile)) {
        return Response.json({ error: 'fileUrl must point to this app storage' }, { status: 400 });
      }
      analysisUrl = fileUrl;
    }

    // Per-user rate limit
    const rl = checkRateLimit(user.id);
    if (!rl.allowed) {
      if (rl.daily) {
        return Response.json({ error: 'Daily extraction limit exceeded. Try again tomorrow.' }, { status: 429 });
      }
      const mins = Math.ceil(rl.remainingMs / 60000);
      return Response.json({ error: `Rate limit exceeded. Try again in ${mins} minute(s).` }, { status: 429 });
    }

    // A fresh link is created for every step that reads the file.
    const sign = async () => {
      if (!fileUri) return analysisUrl;
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: 3600 });
      return signed_url;
    };

    const wordFile = isWordFile(fileName);

    if (wordFile) {
      const response = await fetch(await sign());
      if (!response.ok) return Response.json({ error: 'Could not read the uploaded file' }, { status: 502 });
      const text = await extractWordText(new Uint8Array(await response.arrayBuffer()));
      if (!text) {
        return Response.json({ error: 'This Word file could not be read. Save it as .docx or PDF and upload it again.' }, { status: 422 });
      }
      if (text.trim().length < 20) {
        return Response.json({ error: 'No readable text was found in the file.' }, { status: 422 });
      }

      const plan = await planDocument(base44, { sourceText: text });
      const topics = mergeParts(await extractText(base44, text, plan));
      if (!topics.length && !plan.description.trim()) {
        return Response.json({ error: 'No readable text was found in the file.' }, { status: 422 });
      }
      const structure = { title: plan.title, description: plan.description, topics };
      const completeness = await checkExtractionCompleteness(base44, { sourceText: text }, structure);
      return Response.json({ ...structure, completeness });
    }

    const plan = await planDocument(base44, { fileUrl: analysisUrl });
    const topics = mergeParts(await extractPdf(base44, sign, plan));
    if (!topics.length && !plan.description.trim()) {
      return Response.json({ error: 'No readable text was found in the file.' }, { status: 422 });
    }
    const structure = { title: plan.title, description: plan.description, topics };
    const completeness = await checkExtractionCompleteness(base44, { fileUrl: await sign() }, structure);
    return Response.json({ ...structure, completeness });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}