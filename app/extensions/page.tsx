"use client";

import { CookieSettings } from "@/components/settings/CookieSettings";
import { ExternalLink } from "lucide-react";
import { useStash } from "@/hooks/useStash";

export default function ExtensionsPage() {
  const { extensionSettings } = useStash();
  return (
    <section className="extensions-page" aria-label="Extensions">
      <h1>Extensions</h1>
      <div className="extension-panel">
        <h2>Stashget for Chrome and Brave</h2>
        <p>Find videos, audio, images and files on a page and send them to Stashget Desktop.</p>
        <a href="https://github.com/StashGet/stash-extension" target="_blank" rel="noopener noreferrer">
          Get the extension on GitHub <ExternalLink size={15} />
        </a>
        <ol>
          <li>Download the ZIP from the GitHub Code menu and extract it.</li>
          <li>Open <code>chrome://extensions</code> or <code>brave://extensions</code> and turn on Developer mode.</li>
          <li>Click <strong>Load unpacked</strong> and select the extracted <code>extension</code> folder.</li>
          <li>Open Stashget Desktop once. In your browser, select a media card and click <strong>Open in StashGet</strong>.</li>
        </ol>
      </div>
      <div className="extension-panel preferences">
        {extensionSettings ?? <p>Open Extensions in Stashget Desktop to manage incoming links.</p>}
      </div>
      <CookieSettings />
    </section>
  );
}
