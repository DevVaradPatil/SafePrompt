import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import cssText from "../styles/globals.css?inline";

const CONTAINER_ID = "safeprompt-root";

function mount() {
  // Prevent duplicate mounts
  if (document.getElementById(CONTAINER_ID)) return;

  // Create a host element with Shadow DOM to isolate our Tailwind styles
  const host = document.createElement("div");
  host.id = CONTAINER_ID;
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  // Inject Tailwind styles into the shadow root
  const style = document.createElement("style");
  style.textContent = cssText;
  shadow.appendChild(style);

  // React mount point inside shadow DOM
  const mountPoint = document.createElement("div");
  mountPoint.id = "safeprompt-app";
  shadow.appendChild(mountPoint);

  const root = createRoot(mountPoint);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

// Mount once DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount);
} else {
  mount();
}
