import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { SignInStoreProvider } from "./store/auth.tsx";
import { BrowserRouter } from "react-router-dom";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SignInStoreProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </SignInStoreProvider>
  </StrictMode>,
);
