export interface ExtractedLink {
  text: string;
  href: string;
}

export interface ExtractedHeading {
  level: number;
  text: string;
}

export interface ExtractedFormField {
  name: string;
  type: string;
  placeholder?: string;
}

export interface ExtractedForm {
  id?: string;
  action: string;
  method: string;
  hasPasswordField: boolean;
  fields: ExtractedFormField[];
}

export interface ExtractedPage {
  url: string;
  title: string;
  description: string;
  canonicalUrl?: string;
  favicon?: string;
  contentType: string;
  frameAllowed: boolean;
  frameBlockReason?: string;
  headings: ExtractedHeading[];
  paragraphs: string[];
  links: ExtractedLink[];
  forms: ExtractedForm[];
  textContent: string;
  wordCount: number;
  readingTimeMinutes: number;
  isJson?: boolean;
  jsonPreview?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function getAttr(tag: string, attrName: string): string | undefined {
  const re = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = re.exec(tag);
  if (!match) return undefined;
  return decodeHtmlEntities((match[1] ?? match[2] ?? match[3] ?? '').trim());
}

export function evaluateFramePolicy(headers: Headers): {
  frameAllowed: boolean;
  frameBlockReason?: string;
} {
  const xfo = (headers.get('x-frame-options') || '').trim().toUpperCase();
  if (xfo === 'DENY' || xfo === 'SAMEORIGIN' || xfo.startsWith('ALLOW-FROM')) {
    return {
      frameAllowed: false,
      frameBlockReason: `Blocked by X-Frame-Options: ${xfo}`,
    };
  }

  const csp = headers.get('content-security-policy') || '';
  const faMatch = /frame-ancestors\s+([^;]+)/i.exec(csp);
  if (faMatch) {
    const directive = faMatch[1].trim().toLowerCase();
    if (directive === "'none'" || directive === "'self'" || !directive.includes('*')) {
      return {
        frameAllowed: false,
        frameBlockReason: `Restricted by CSP frame-ancestors (${faMatch[1].trim()})`,
      };
    }
  }

  return { frameAllowed: true };
}

function resolveSafeHttpUrl(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw, baseUrl);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function extractPageContent(
  rawBody: string,
  finalUrl: string,
  headers: Headers,
): ExtractedPage {
  const contentType = headers.get('content-type') || 'text/html';
  const policy = evaluateFramePolicy(headers);
  const parsedUrl = new URL(finalUrl);
  const defaultFavicon = `${parsedUrl.origin}/favicon.ico`;

  if (contentType.includes('application/json')) {
    let pretty = rawBody.slice(0, 20000);
    try {
      pretty = JSON.stringify(JSON.parse(rawBody), null, 2).slice(0, 25000);
    } catch {
      // Keep raw truncated text
    }
    return {
      url: finalUrl,
      title: `${parsedUrl.hostname} (JSON)`,
      description: 'JSON response payload',
      favicon: defaultFavicon,
      contentType,
      frameAllowed: policy.frameAllowed,
      frameBlockReason: policy.frameBlockReason,
      headings: [],
      paragraphs: [],
      links: [],
      forms: [],
      textContent: pretty,
      wordCount: pretty.split(/\s+/).filter(Boolean).length,
      readingTimeMinutes: 1,
      isJson: true,
      jsonPreview: pretty,
    };
  }

  if (!contentType.includes('html') && !contentType.includes('xml')) {
    const plain = rawBody.slice(0, 25000);
    const words = plain.split(/\s+/).filter(Boolean).length;
    return {
      url: finalUrl,
      title: parsedUrl.pathname.split('/').pop() || parsedUrl.hostname,
      description: `Plain content (${contentType})`,
      favicon: defaultFavicon,
      contentType,
      frameAllowed: policy.frameAllowed,
      frameBlockReason: policy.frameBlockReason,
      headings: [],
      paragraphs: plain.split(/\n{2,}/).slice(0, 60).map((p) => p.trim()).filter(Boolean),
      links: [],
      forms: [],
      textContent: plain,
      wordCount: words,
      readingTimeMinutes: Math.max(1, Math.ceil(words / 200)),
    };
  }

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(rawBody);
  const title = titleMatch ? stripTags(titleMatch[1]) : parsedUrl.hostname;

  let description = '';
  let canonicalUrl: string | undefined;
  let favicon: string | undefined;

  const metaTags = rawBody.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags.slice(0, 50)) {
    const name = (getAttr(tag, 'name') || getAttr(tag, 'property') || '').toLowerCase();
    const content = getAttr(tag, 'content');
    if (!description && (name === 'description' || name === 'og:description') && content) {
      description = content.slice(0, 400);
    }
  }

  const linkTags = rawBody.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags.slice(0, 40)) {
    const rel = (getAttr(tag, 'rel') || '').toLowerCase();
    const href = getAttr(tag, 'href');
    if (!canonicalUrl && rel === 'canonical') {
      canonicalUrl = resolveSafeHttpUrl(href, finalUrl);
    }
    if (!favicon && (rel.includes('icon') || rel === 'shortcut icon')) {
      favicon = resolveSafeHttpUrl(href, finalUrl);
    }
  }

  // Remove script/style/nav/footer blocks before extracting readable body
  const cleanedHtml = rawBody
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');

  const headings: ExtractedHeading[] = [];
  const headingRe = /<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headingRe.exec(cleanedHtml)) !== null && headings.length < 40) {
    const txt = stripTags(hMatch[2]);
    if (txt && txt.length >= 2 && txt.length <= 220) {
      headings.push({ level: Number(hMatch[1]), text: txt });
    }
  }

  const paragraphs: string[] = [];
  const pRe = /<(?:p|li|blockquote)\b[^>]*>([\s\S]*?)<\/(?:p|li|blockquote)>/gi;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRe.exec(cleanedHtml)) !== null && paragraphs.length < 80) {
    const txt = stripTags(pMatch[1]);
    if (txt && txt.length >= 24) {
      paragraphs.push(txt);
    }
  }

  const links: ExtractedLink[] = [];
  const seenHref = new Set<string>();
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let aMatch: RegExpExecArray | null;
  while ((aMatch = aRe.exec(cleanedHtml)) !== null && links.length < 60) {
    const href = resolveSafeHttpUrl(getAttr(`<a ${aMatch[1]}>`, 'href'), finalUrl);
    const txt = stripTags(aMatch[2]);
    if (href && txt && txt.length >= 2 && !seenHref.has(href)) {
      seenHref.add(href);
      links.push({ text: txt.slice(0, 120), href });
    }
  }

  const forms: ExtractedForm[] = [];
  const formRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = formRe.exec(cleanedHtml)) !== null && forms.length < 10) {
    const fTag = `<form ${fMatch[1]}>`;
    const action = resolveSafeHttpUrl(getAttr(fTag, 'action'), finalUrl) || finalUrl;
    const method = (getAttr(fTag, 'method') || 'GET').toUpperCase();
    const id = getAttr(fTag, 'id');
    const fields: ExtractedFormField[] = [];
    let hasPasswordField = false;

    const inputTags = fMatch[2].match(/<(?:input|textarea|select)\b[^>]*>/gi) || [];
    for (const inputTag of inputTags.slice(0, 20)) {
      const type = (getAttr(inputTag, 'type') || 'text').toLowerCase();
      if (type === 'password') hasPasswordField = true;
      if (type === 'hidden') continue;
      const name = getAttr(inputTag, 'name') || getAttr(inputTag, 'id') || type;
      const placeholder = getAttr(inputTag, 'placeholder');
      fields.push({ name, type, placeholder });
    }

    forms.push({ id, action, method, hasPasswordField, fields });
  }

  const fallbackText =
    paragraphs.length > 0 ? paragraphs.join('\n\n') : stripTags(cleanedHtml).slice(0, 18000);
  const textContent = fallbackText.slice(0, 24000);
  const wordCount = textContent.split(/\s+/).filter(Boolean).length;

  return {
    url: finalUrl,
    title: title || parsedUrl.hostname,
    description,
    canonicalUrl,
    favicon: favicon || defaultFavicon,
    contentType,
    frameAllowed: policy.frameAllowed,
    frameBlockReason: policy.frameBlockReason,
    headings,
    paragraphs,
    links,
    forms,
    textContent,
    wordCount,
    readingTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
  };
}
