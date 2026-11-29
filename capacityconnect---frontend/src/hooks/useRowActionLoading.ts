import { useState, useCallback } from 'react';

/**
 * Hook to manage isolated, record-level processing states for CRUD mutations.
 * Guarantees that only the targeted record/action displays a spinner or busy indicator,
 * without blocking or blurring other rows or parent containers.
 */
export function useRowActionLoading() {
  const [processingRows, setProcessingRows] = useState<Record<string, string | null>>({});

  const isRowProcessing = useCallback(
    (id: string, actionType?: string) => {
      if (!processingRows[id]) return false;
      if (actionType) return processingRows[id] === actionType;
      return true;
    },
    [processingRows]
  );

  const getRowAction = useCallback(
    (id: string) => {
      return processingRows[id] || null;
    },
    [processingRows]
  );

  const executeRowAction = useCallback(
    async <T,>(
      id: string,
      actionType: string,
      actionFn: () => Promise<T>,
      onError?: (error: unknown) => void
    ): Promise<T | undefined> => {
      // Prevent duplicate triggering on the same record while allowing concurrent operations on others
      if (processingRows[id]) {
        return undefined;
      }

      setProcessingRows((prev) => ({
        ...prev,
        [id]: actionType,
      }));

      try {
        const result = await actionFn();
        return result;
      } catch (error) {
        if (onError) {
          onError(error);
        } else {
          console.error(`Error during action "${actionType}" on record ${id}:`, error);
        }
        throw error;
      } finally {
        setProcessingRows((prev) => {
          if (!prev[id]) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [processingRows]
  );

  const setRowProcessing = useCallback((id: string, actionType: string | null) => {
    setProcessingRows((prev) => {
      if (actionType === null) {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return {
        ...prev,
        [id]: actionType,
      };
    });
  }, []);

  return {
    processingRows,
    isRowProcessing,
    getRowAction,
    executeRowAction,
    setRowProcessing,
  };
}
