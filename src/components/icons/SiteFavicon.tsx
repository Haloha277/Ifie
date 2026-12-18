import { Globe } from 'lucide-react';
import { useState } from 'react';
import { getFaviconProxyUrl } from '../../utils/url';

interface SiteFaviconProps {
  url: string;
  explicitFavicon?: string;
  alt?: string;
  size?: number;
  className?: string;
}

export function SiteFavicon({
  url,
  explicitFavicon,
  alt = '',
  size = 24,
  className = '',
}: SiteFaviconProps) {
  const proxySrc = getFaviconProxyUrl(url);
  const initialSrc = proxySrc || explicitFavicon;
  const [src, setSrc] = useState<string | undefined>(initialSrc);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <Globe
        style={{ width: size, height: size }}
        className={`text-zinc-400 shrink-0 ${className}`}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className={`object-contain rounded-md shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onError={() => {
        if (src === proxySrc && explicitFavicon && explicitFavicon !== proxySrc) {
          setSrc(explicitFavicon);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}
