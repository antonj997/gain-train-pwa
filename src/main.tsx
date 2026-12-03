import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { dismissMessage, notify } from "./lib/message-store";
import { relayoutOnRotate } from "./lib/relayout-on-rotate";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { t } from "./i18n";
import "./index.css";
import "./styles/usability.css";
import "./styles/pages.css";
import "./styles/details.css";
import "./styles/items.css";
import "./styles/muscles.css";
import "./styles/messages.css";
import "./styles/gestures.css";
import "./styles/sport.css";

const UPDATE_CHECK_MS = 60 * 60 * 1000;
let updateReady = false;
const update = registerSW({
  onNeedRefresh() {
    updateReady = true;
    showUpdate();
  },
  onOfflineReady() {
    notify(t("app.offlineReady"));
  },
  // An installed app can stay open for days without a navigation, which is when
  // browsers normally look for a new version. Check on return and hourly.
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (navigator.onLine) registration.update().catch(() => {});
    };
    setInterval(check, UPDATE_CHECK_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  },
});
function showUpdate() {
  if (!updateReady) return;
  if (location.pathname.includes("/workout/")) {
    dismissMessage("app-update");
    return;
  }
  // Under the page header until it is installed, never over a workout.
  notify(t("app.updateReady"), {
    key: "app-update",
    sticky: true,
    action: {
      label: t("app.update"),
      run: () => {
        if (!location.pathname.includes("/workout/")) void update(true);
      },
    },
  });
}
window.addEventListener("gain-route-change", showUpdate);
relayoutOnRotate();
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

// Remove the legacy network cache; workout records live in IndexedDB.
if ("caches" in window) void caches.delete("supabase-cache");
