interface Window {
  saucer?: {
    startDrag(): Promise<void>
    minimize(enabled: boolean): Promise<void>
    maximize(enabled: boolean): Promise<void>
    maximized(): Promise<boolean>
    close(): Promise<void>
    exposed: {
      solve(request: string): Promise<string>
      isFullscreen(): Promise<boolean>
      setFullscreen(enabled: boolean): Promise<void>
    }
  }
}
