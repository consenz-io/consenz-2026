import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import checkExtractionCompleteness from '../../shared/checkExtractionCompleteness.ts';
import { isWordFile, extractWordText } from '../../shared/wordDocumentText.ts';
import { buildPlanPrompt, buildSectionPrompt, buildDescriptionPrompt, PLAN_SCHEMA, SECTIONS_SCHEMA, DESCRIPTION_SCHEMA } from '../../shared/extractionPrompts.ts';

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
      const target = previous && normalizeTitle(previous.title) === normalizeTitle(title) ? previous : null;
      // A page read by two overlapping parts must not appear twice.
      const seen = new Set((target ? target.sections : []).map(section => normalizeTitle(section.content)));
      const fresh = sections.filter(section => {
        const key = normalizeTitle(section.content);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (!fresh.length) continue;
      if (target) target.sections.push(...fresh);
      else topics.push({ title, sections: fresh });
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

  // Models sometimes omit the page count. A focused second question recovers it
  // far more reliably than guessing, because the chunking depends on it.
  let pages = Math.round(Number(plan?.totalPages));
  if ((!Number.isFinite(pages) || pages < 1) && source.fileUrl) {
    const retry = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: 'How many physical pages does the attached document have? Count every page, including the last. Return only totalPages.',
      file_urls: [source.fileUrl],
      response_json_schema: {
        type: 'object',
        properties: { totalPages: { type: 'integer' } },
        required: ['totalPages'],
      },
    });
    pages = Math.round(Number(retry?.totalPages));
  }

  return {
    title: typeof plan?.title === 'string' ? plan.title : '',
    totalPages: Number.isFinite(pages) && pages > 0 ? pages : 0,
    topics: Array.isArray(plan?.topics) ? plan.topics.filter(topic => topic && typeof topic.title === 'string' && topic.title.trim()) : [],
    tableOfContents: {
      heading: typeof plan?.tableOfContents?.heading === 'string' ? plan.tableOfContents.heading.trim() : '',
      entries: Array.isArray(plan?.tableOfContents?.entries) ? plan.tableOfContents.entries.filter(entry => typeof entry === 'string' && entry.trim()).map(entry => entry.trim()).slice(0, 40) : [],
    },
  };
}

function words(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2);
}

// The description must rest on a sentence that really exists in the extracted
// body, so a plausible-sounding background that the document never mentions is
// dropped instead of being shown to readers.
function isGroundedIn(body, quote) {
  const quoteWords = words(quote);
  if (quoteWords.length < 4) return false;
  const bodyWords = new Set(words(body));
  const hits = quoteWords.filter(word => bodyWords.has(word)).length;
  return hits / quoteWords.length >= 0.8;
}

function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// "1. Definitions .......... 2" becomes "1. Definitions", so a printed entry can
// be compared with the headings that were really extracted.
function contentsLabel(entry) {
  const raw = String(entry || '');
  const label = raw.replace(/[.·…]{2,}\s*\d+\s*$/, '').replace(/\s{2,}\d+\s*$/, '').trim();
  return label || raw.trim();
}

// A contents list is only shown when its entries match headings that actually
// exist in the document, so an unreadable file cannot produce a made-up one.
function verifiedContents(tableOfContents, topics) {
  const entries = Array.isArray(tableOfContents?.entries) ? tableOfContents.entries : [];
  if (!entries.length) return null;
  const titles = topics.map(topic => normalizeTitle(topic.title)).filter(title => title.length >= 3);
  const kept = entries.filter(entry => {
    const label = normalizeTitle(contentsLabel(entry));
    if (label.length < 3) return false;
    return titles.some(title => title === label || title.includes(label) || label.includes(title));
  });
  return kept.length * 2 >= entries.length ? { heading: tableOfContents.heading, entries: kept } : null;
}

// The document's own table of contents belongs to the description, not to the
// clauses: it describes what the document contains instead of being part of it.
function contentsBlock(tableOfContents) {
  const entries = Array.isArray(tableOfContents?.entries) ? tableOfContents.entries.filter(Boolean) : [];
  if (!entries.length) return '';
  const heading = tableOfContents?.heading ? `<p><strong>${escapeHtml(tableOfContents.heading)}</strong></p>` : '';
  return `${heading}<ul>${entries.map(entry => `<li>${escapeHtml(contentsLabel(entry))}</li>`).join('')}</ul>`;
}

async function describeDocument(base44, { title, topics, tableOfContents }) {
  const body = topics
    .flatMap(topic => topic.sections.map(section => section.content))
    .join('\n\n')
    .slice(0, 6000);
  const toc = verifiedContents(tableOfContents, topics);
  const contents = contentsBlock(toc);
  if (!body.trim()) return contents;

  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: buildDescriptionPrompt({ title, body, tableOfContents: toc }),
    response_json_schema: DESCRIPTION_SCHEMA,
  });
  const description = typeof result?.description === 'string' ? result.description.trim() : '';
  const quote = typeof result?.sourceQuote === 'string' ? result.sourceQuote.trim() : '';
  const grounding = [body, (toc?.entries || []).join('\n')].join('\n');
  const grounded = description && isGroundedIn(grounding, quote) ? description : '';
  return `${grounded}${contents}`;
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
    lastPageSeen: Number.isFinite(Number(part?.lastPageSeen)) ? Math.round(Number(part.lastPageSeen)) : (to || 0),
  };
}

async function extractPdf(base44, sign, plan, startPage = 1) {
  const parts = [];
  let limit = Math.min(Math.max(plan.totalPages, 1), MAX_PAGES);
  let nextPage = startPage;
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

    // The plan's page count is authoritative. Only a concrete page number the
    // model actually transcribed beyond it extends the run, never a guess, so
    // pages that do not exist are never requested and duplicated.
    const lastSeen = Math.max(...wave.map(part => part.lastPageSeen || 0));
    const lastRange = ranges[ranges.length - 1];
    if (lastSeen > limit) limit = Math.min(lastSeen, MAX_PAGES);
    nextPage = lastRange.to + 1;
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

    const { importFileId, fileUrl, fileName } = await req.json();
    const appId = secrets.get('BASE44_APP_ID');
    let analysisUrl;
    let fileUri = null;
    let uploadName = typeof fileName === 'string' ? fileName.slice(0, 200) : '';

    if (importFileId !== undefined) {
      // A private upload is reachable only through the record its uploader
      // created: ImportFile.create forces userId to the caller, and created_by_id
      // is set by the platform. A file address alone (another user's mp/private
      // URI) therefore proves nothing and is never signed here.
      if (typeof importFileId !== 'string' || !/^[a-zA-Z0-9]{20,40}$/.test(importFileId)) {
        return Response.json({ error: 'Invalid uploaded file reference' }, { status: 400 });
      }
      const records = await base44.asServiceRole.entities.ImportFile
        .filter({ id: importFileId })
        .catch(() => []);
      const record = records[0];
      if (!record || record.created_by_id !== user.id || record.userId !== user.id) {
        return Response.json({ error: 'Invalid uploaded file reference' }, { status: 400 });
      }
      fileUri = record.fileUri;
      uploadName = typeof record.fileName === 'string' ? record.fileName.slice(0, 200) : uploadName;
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

    const wordFile = isWordFile(uploadName);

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
      if (!topics.length) {
        return Response.json({ error: 'No readable text was found in the file.' }, { status: 422 });
      }
      const description = await describeDocument(base44, { title: plan.title, topics, tableOfContents: plan.tableOfContents });
      const structure = { title: plan.title, description, topics };
      const completeness = await checkExtractionCompleteness(base44, { sourceText: text }, structure);
      return Response.json({ ...structure, completeness });
    }

    // The plan must read the file itself. A private upload has no public URL, so
    // it is signed here like every other step that inspects the document.
    const plan = await planDocument(base44, { fileUrl: await sign() });
    // An unreadable page count still yields a first pass over the opening pages:
    // the audit then reports the pages that are missing instead of failing flat.
    if (!plan.totalPages) plan.totalPages = PAGES_PER_CHUNK;
    let topics = mergeParts(await extractPdf(base44, sign, plan));
    if (!topics.length) {
      return Response.json({ error: 'No readable text was found in the file.' }, { status: 422 });
    }

    // The plan can undercount the pages. The audit reads the whole file, so one
    // corrective pass fills the gap instead of returning a partial document.
    // The description is built first because it carries the table of contents:
    // the audit then finds front matter in its place instead of reporting it missing.
    let description = await describeDocument(base44, { title: plan.title, topics, tableOfContents: plan.tableOfContents });
    let completeness = await checkExtractionCompleteness(base44, { fileUrl: await sign() }, { title: plan.title, description, topics });
    if (completeness.totalPages > plan.totalPages && plan.totalPages < MAX_PAGES) {
      const extended = { ...plan, totalPages: Math.min(completeness.totalPages, MAX_PAGES) };
      const remaining = mergeParts(await extractPdf(base44, sign, extended, plan.totalPages + 1));
      if (remaining.length) {
        topics = mergeParts([{ topics }, { topics: remaining }]);
        description = await describeDocument(base44, { title: plan.title, topics, tableOfContents: plan.tableOfContents });
        completeness = await checkExtractionCompleteness(base44, { fileUrl: await sign() }, { title: plan.title, description, topics });
      }
    }

    const structure = { title: plan.title, description, topics };
    return Response.json({ ...structure, completeness });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}