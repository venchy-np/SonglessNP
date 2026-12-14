import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('SonglessNP ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#0E120F] text-[#EDF2EE] flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-[#151A16] border border-[#273029] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#EDF2EE]">Something went wrong</h2>
            <p className="text-sm text-[#94A097] leading-relaxed">
              We hit an unexpected issue while loading your session. Reloading restores a clean game state.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2.5 text-sm font-semibold bg-[#2AC769] text-[#07110A] rounded-xl hover:bg-[#36D677] transition-colors cursor-pointer"
            >
              Reload SonglessNP
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
