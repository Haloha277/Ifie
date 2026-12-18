import type { BrowserExtension, ExtractedPageData } from '../types/browser';

export const DEFAULT_EXTENSIONS: BrowserExtension[] = [
  {
    id: 'ifie-focus-reader',
    name: 'IFIE Focus Reader',
    version: '1.2.0',
    author: 'IFIE Core',
    description:
      'Enhances typography measure, line-height, and heading hierarchy inside Safe Reader mode for long-form technical reading.',
    enabled: true,
    permissions: ['pageReader', 'appearance', 'storage'],
    settings: {
      comfortableMeasure: true,
      showReadingTime: true,
    },
    storage: {},
    capabilitiesSummary: 'Formats extracted Reader articles with balanced column measure and outline anchors.',
  },
  {
    id: 'ifie-link-inspector',
    name: 'Link & Meta Inspector',
    version: '1.0.4',
    author: 'IFIE Core',
    description:
      'Inspects canonical URLs, heading outlines, form structures, and outbound links on the active page without third-party tracking.',
    enabled: true,
    permissions: ['pageReader', 'links'],
    settings: {
      highlightExternalLinks: true,
    },
    storage: {},
    capabilitiesSummary: 'Surfaces canonical metadata, H1-H4 outline, and link inventory in the page drawer.',
  },
  {
    id: 'ifie-json-formatter',
    name: 'JSON & API Inspector',
    version: '1.1.0',
    author: 'IFIE Core',
    description:
      'Automatically pretty-prints JSON endpoints and validates structured payload keys in Reader View.',
    enabled: true,
    permissions: ['pageReader', 'storage'],
    settings: {
      indentSpaces: 2,
    },
    storage: {},
    capabilitiesSummary: 'Detects application/json payloads and renders formatted monospace trees.',
  },
  {
    id: 'ifie-night-tint',
    name: 'Calibrated Night Tint',
    version: '1.0.1',
    author: 'IFIE Core',
    description:
      'Applies a low-glare warm contrast filter across bright embedded web frames during night browsing.',
    enabled: false,
    permissions: ['appearance', 'tabs'],
    settings: {
      warmthLevel: 15,
    },
    storage: {},
    capabilitiesSummary: 'Reduces harsh white luminance on embedded frames when enabled.',
  },
];

export interface ExtensionPageInsight {
  extensionId: string;
  title: string;
  items: Array<{ label: string; value: string }>;
}

export function runEnabledExtensionInsights(
  extensions: BrowserExtension[],
  pageData?: ExtractedPageData,
): ExtensionPageInsight[] {
  if (!pageData) return [];
  const insights: ExtensionPageInsight[] = [];

  const linkInspector = extensions.find((e) => e.id === 'ifie-link-inspector' && e.enabled);
  if (linkInspector) {
    insights.push({
      extensionId: linkInspector.id,
      title: 'Meta & Structure Outline',
      items: [
        { label: 'Canonical', value: pageData.canonicalUrl || pageData.url },
        { label: 'Headings', value: `${pageData.headings.length} detected` },
        { label: 'Outbound Links', value: `${pageData.links.length} unique` },
        { label: 'Forms', value: `${pageData.forms.length} detected` },
      ],
    });
  }

  return insights;
}
