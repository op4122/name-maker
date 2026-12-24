import { useEffect, useState } from 'react';

/** The small picture of a saved design. A design that was kept before it was drawn shows its name. */
export function Picture({ of, name }: { of: Blob | null; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!of) return;
    const made = URL.createObjectURL(of);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [of]);
  return <span className="picture">{of ? url && <img src={url} alt="" /> : <b dir="auto" aria-hidden="true">{name}</b>}</span>;
}
