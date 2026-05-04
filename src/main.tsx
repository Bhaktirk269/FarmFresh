import { createRoot } from "react-dom/client";
import React from "react";
import "./index.css";
import App from "./App.tsx";

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  state = { hasError: false, error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "2rem", fontFamily: "sans-serif", maxWidth: "600px", margin: "0 auto" }}>
          <h1 style={{ color: "#b91c1c" }}>Something went wrong</h1>
          <p>The app failed to load. Check the browser console for details.</p>
          <pre style={{ background: "#f3f4f6", padding: "1rem", overflow: "auto", fontSize: "12px" }}>
            {this.state.error?.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById("root");
if (root) {
  root.innerHTML = "";
  createRoot(root).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
