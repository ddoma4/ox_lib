import { Component, type ErrorInfo, type ReactNode } from "react";

/** Keeps a render error from leaving a broken UI over the game. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info.componentStack); }
  override render() { return this.state.failed ? null : this.props.children; }
}
