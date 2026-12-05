import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Client-only QR code image rendered with zero external API calls. */
export function QrCodeImage({ value, size = 176 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-lg border border-border bg-muted text-xs text-muted-foreground"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt="QR code for pharmacy arrival verification"
      className="rounded-lg border border-border bg-card p-2"
    />
  );
}