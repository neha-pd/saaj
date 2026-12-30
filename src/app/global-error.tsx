"use client";

import { useEffect, useState } from "react";
import { reloadOnce } from "@/lib/fresh-start";

/** When even the frame around the pages fails. It can't use the site's styles, so it brings its own. */
export default function GlobalError({ error }: { error: Error }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    console.error(error);
    if (reloadOnce()) return;
    const t = setTimeout(() => setShown(true), 0);
    return () => clearTimeout(t);
  }, [error]);
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#fffefd", color: "#1d2a4f", font: "18px/1.6 system-ui, sans-serif", textAlign: "center" }}>
        <title>SAAJ</title>
        {shown && (
          <div style={{ padding: 24 }}>
            <p style={{ font: "400 34px/1.1 Georgia, serif", margin: 0 }}>This page didn&rsquo;t open</p>
            <p style={{ margin: "14px 0 26px" }}>Check your internet and try again. Your bag is safe.</p>
            <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 48, padding: "0 28px", border: 0, borderRadius: 99, background: "#a8265d", color: "#fff", font: "inherit", cursor: "pointer" }}>
              Try again
            </button>
          </div>
        )}
      </body>
    </html>
  );
}
