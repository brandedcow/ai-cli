import { useState, useMemo, useCallback } from "react";
import { scanFiles, type FileEntry } from "../../utils/files.js";

export interface FileMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredFiles: FileEntry[];
  handleInputChange: (value: string, setInputValue: (v: string) => void) => void;
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: (val?: string) => void;
  getSelectedFile: () => FileEntry | null;
  replaceAtQuery: (currentInput: string, file: FileEntry) => string;
  cancelAtQuery: (currentInput: string) => string;
}

/** Extract the query after the last unresolved @ (not followed by a path separator or space) */
function extractAtQuery(value: string): { query: string; atIndex: number } | null {
  // Find the last @ that isn't part of a resolved @path (resolved = contains / or ends with an extension-like pattern)
  const match = value.match(/@([^@\s]*)$/);
  if (!match) return null;
  const query = match[1] ?? "";
  const atIndex = value.lastIndexOf("@" + query);
  return { query, atIndex };
}

function fuzzyMatch(query: string, target: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  return qi === q.length;
}

export function useFileMenu(inputValue: string): FileMenuState {
  const [_isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);
  const [allFiles] = useState<FileEntry[]>(() => {
    try {
      return scanFiles(process.cwd());
    } catch {
      return [];
    }
  });

  const atQueryResult = useMemo(() => extractAtQuery(inputValue), [inputValue]);

  const filteredFiles = useMemo(() => {
    if (!atQueryResult) return [];
    const { query } = atQueryResult;
    return allFiles.filter(
      (f) => fuzzyMatch(query, f.name) || fuzzyMatch(query, f.relativePath)
    );
  }, [atQueryResult, allFiles]);

  const isOpen = _isOpen && filteredFiles.length > 0 && (dismissedAt === null || (inputValue !== dismissedAt && inputValue.length > dismissedAt.length));

  const handleInputChange = useCallback(
    (value: string, setInputValue: (v: string) => void) => {
      setInputValue(value);
      const result = extractAtQuery(value);
      if (result !== null) {
        setIsOpen(true);
        setSelectedIndex(0);
      } else {
        setIsOpen(false);
      }
    },
    []
  );

  const moveUp = useCallback(() => {
    setSelectedIndex((i) => Math.max(0, i - 1));
  }, []);

  const moveDown = useCallback((count: number) => {
    setSelectedIndex((i) => Math.min(count - 1, i + 1));
  }, []);

  const close = useCallback((val?: string) => {
    setIsOpen(false);
    setSelectedIndex(0);
    setDismissedAt(val ?? inputValue);
  }, [inputValue]);

  const getSelectedFile = useCallback((): FileEntry | null => {
    return filteredFiles[selectedIndex] ?? null;
  }, [filteredFiles, selectedIndex]);

  const replaceAtQuery = useCallback(
    (currentInput: string, file: FileEntry): string => {
      const result = extractAtQuery(currentInput);
      if (!result) return currentInput;
      const { atIndex } = result;
      return currentInput.slice(0, atIndex) + "@" + file.relativePath + currentInput.slice(atIndex + 1 + result.query.length);
    },
    []
  );

  const cancelAtQuery = useCallback((currentInput: string): string => {
    const result = extractAtQuery(currentInput);
    if (!result) return currentInput;
    const { atIndex, query } = result;
    return currentInput.slice(0, atIndex) + currentInput.slice(atIndex + 1 + query.length);
  }, []);

  return {
    isOpen,
    selectedIndex,
    filteredFiles,
    handleInputChange,
    moveUp,
    moveDown,
    close,
    getSelectedFile,
    replaceAtQuery,
    cancelAtQuery,
  };
}
