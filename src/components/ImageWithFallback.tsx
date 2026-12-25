import { useState } from "react";
import { Shirt } from "lucide-react";

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ImageWithFallback({
  src,
  alt,
  className = "w-full h-full object-cover",
  fallbackTitle,
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#F4F4F2] text-[#7A7A82] px-4 text-center"
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-6 h-6 stroke-[1.5]" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-[#5C5C63] line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
