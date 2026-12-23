import { createRoot } from "react-dom/client";
import App from "./app/App";
import { I18nProvider, LanguageToggle } from "./i18n";
import "./styles/index.css";

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <App />
    <LanguageToggle />
  </I18nProvider>
);
