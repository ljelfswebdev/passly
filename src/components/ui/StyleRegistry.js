"use client";
import { useState } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";

// Keep streamed React Select styles outside the markup React hydrates.
export default function StyleRegistry({ children }) {
  const [{ cache, flush }] = useState(() => {
    const cache = createCache({ key: "politest" });
    cache.compat = true;
    const original = cache.insert;
    let names = [];
    if (typeof document === "undefined")
      cache.insert = (selector, serialized, ...rest) => {
        if (cache.inserted[serialized.name] === undefined) names.push(serialized.name);
        return original(selector, serialized, ...rest);
      };
    return {
      cache,
      flush() {
        const batch = names;
        names = [];
        return batch;
      },
    };
  });
  useServerInsertedHTML(() => {
    const names = flush();
    if (!names.length) return null;
    return (
      <style
        data-emotion={cache.key + " " + names.join(" ")}
        dangerouslySetInnerHTML={{ __html: names.map((name) => cache.inserted[name]).join("") }}
      />
    );
  });
  return <CacheProvider value={cache}>{children}</CacheProvider>;
}
