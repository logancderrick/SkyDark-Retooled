import { Component, type ReactNode, type ErrorInfo } from "react";

interface Props {
  children: ReactNode;
  /** Optional custom UI when an error is caught. Pass a render function to receive a reset callback. */
  fallback?: ReactNode | ((reset: () => void) => ReactNode);
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[SkyDark] Render error:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const reset = () => this.setState({ hasError: false, error: null });
      if (this.props.fallback) {
        if (typeof this.props.fallback === "function") {
          return this.props.fallback(reset);
        }
        return this.props.fallback;
      }
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-4 bg-skydark-bg px-8 text-center text-skydark-text font-sans">
          <div className="text-4xl">⚠️</div>
          <h2 className="text-xl font-semibold">Something went wrong</h2>
          <p className="max-w-sm text-sm text-skydark-text-secondary">
            {this.state.error?.message ?? "An unexpected error occurred."}
          </p>
          <a href="#/calendar" className="mt-1 font-semibold text-skydark-accent">
            Go to Calendar
          </a>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="mt-2 rounded-lg bg-skydark-accent px-5 py-2 font-semibold text-white"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
