import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application Error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F8F7] text-[#141416] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E5E2] rounded-lg p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#5C5C63] leading-relaxed">
              Style Hub encountered an unexpected error. Please reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#141416] hover:bg-[#1E3A5F] rounded-md transition-colors cursor-pointer"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
