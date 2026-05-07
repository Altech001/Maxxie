import { useCallback, useEffect, useRef, useState } from "react";

type UseMessagesOptions = {
  status: string;
};

/**
 * Manages auto-scroll behaviour for message lists.
 * Tracks whether the user has scrolled up and should not be
 * auto-scrolled to the bottom when new messages arrive.
 */
export function useMessages({ status }: UseMessagesOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasSentMessage, setHasSentMessage] = useState(false);

  // Auto-scroll when streaming and user hasn't manually scrolled up
  useEffect(() => {
    if (status === "streaming" && isAtBottom) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [status, isAtBottom]);

  useEffect(() => {
    if (status === "submitted") {
      setHasSentMessage(true);
    }
  }, [status]);

  const onViewportEnter = useCallback(() => {
    setIsAtBottom(true);
  }, []);

  const onViewportLeave = useCallback(() => {
    setIsAtBottom(false);
  }, []);

  return {
    containerRef,
    endRef,
    isAtBottom,
    onViewportEnter,
    onViewportLeave,
    hasSentMessage,
  };
}
