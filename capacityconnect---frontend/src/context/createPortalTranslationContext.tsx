import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

export type PortalKey = 'trainee' | 'trainer' | 'admin';

export interface PortalLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
}

export const PORTAL_LANGUAGES: PortalLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

export interface PortalTranslationContextValue {
  portal: PortalKey;
  language: string;
  setLanguage: (lang: string) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  languages: PortalLanguageOption[];
}

function getAuthenticatedUserId(): string {
  try {
    const rawUser =
      localStorage.getItem('cc_user') ||
      localStorage.getItem('user') ||
      localStorage.getItem('auth_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.id) return String(parsed.id);
      if (parsed?.userId) return String(parsed.userId);
      if (parsed?.email) return String(parsed.email);
    }
    const token = localStorage.getItem('cc_access_token') || localStorage.getItem('accessToken');
    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload?.sub) return String(payload.sub);
    }
  } catch {
    // ignore storage/parse errors
  }
  return 'anonymous';
}

function getPreferenceKey(userId: string, portal: PortalKey): string {
  return `${userId}:${portal}:language`;
}

export function createPortalTranslationContext(portal: PortalKey) {
  const Context = createContext<PortalTranslationContextValue | undefined>(undefined);

  const Provider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [userId, setUserId] = useState<string>(() => getAuthenticatedUserId());
    const [language, setLanguageState] = useState<string>(() => {
      try {
        return localStorage.getItem(getPreferenceKey(getAuthenticatedUserId(), portal)) || 'en';
      } catch {
        return 'en';
      }
    });

    const containerRef = useRef<HTMLDivElement | null>(null);
    const originalTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
    const translationCache = useRef<Map<string, string>>(new Map());
    const isApplyingRef = useRef(false);
    const hasTranslatedRef = useRef(false);

    // Sync userId if auth changes in localStorage
    useEffect(() => {
      const currentId = getAuthenticatedUserId();
      if (currentId !== userId) {
        setUserId(currentId);
        try {
          const saved = localStorage.getItem(getPreferenceKey(currentId, portal)) || 'en';
          setLanguageState(saved);
        } catch {
          setLanguageState('en');
        }
      }
    }, [userId]);

    const translateText = useCallback(async (text: string, targetLang: string): Promise<string> => {
      const trimmed = text.trim();
      if (!trimmed || targetLang === 'en') return text;

      const cacheKey = `${targetLang}:${trimmed}`;
      const cached = translationCache.current.get(cacheKey);
      if (cached) return text.replace(trimmed, cached);

      const translateFn = (window as any).translate;
      if (typeof translateFn === 'function') {
        try {
          const res = await Promise.resolve(translateFn(trimmed, targetLang));
          if (typeof res === 'string' && res) {
            translationCache.current.set(cacheKey, res);
            return text.replace(trimmed, res);
          }
        } catch {
          // fall through
        }
      }

      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(trimmed)}`;
        const resp = await fetch(url);
        if (resp.ok) {
          const data = await resp.json();
          const translated = Array.isArray(data?.[0])
            ? data[0].map((part: any) => part?.[0] || '').join('')
            : '';
          if (translated) {
            translationCache.current.set(cacheKey, translated);
            return text.replace(trimmed, translated);
          }
        }
      } catch {
        // keep original on network error
      }
      return text;
    }, []);

    const applyTranslationToContainer = useCallback(
      async (targetLang: string) => {
        const root = containerRef.current;
        if (!root || isApplyingRef.current) return;

        isApplyingRef.current = true;
        try {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
              const parent = node.parentElement;
              if (!parent) return NodeFilter.FILTER_REJECT;
              const tag = parent.tagName;
              if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE') {
                return NodeFilter.FILTER_REJECT;
              }
              if (parent.closest('[data-no-translate="true"]')) {
                return NodeFilter.FILTER_REJECT;
              }
              if (!node.nodeValue || !node.nodeValue.trim()) {
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_ACCEPT;
            },
          });

          const textNodes: Text[] = [];
          let current = walker.nextNode();
          while (current) {
            textNodes.push(current as Text);
            current = walker.nextNode();
          }

          if (targetLang === 'en') {
            for (const textNode of textNodes) {
              const original = originalTextMap.current.get(textNode);
              if (original !== undefined && textNode.nodeValue !== original) {
                textNode.nodeValue = original;
              }
            }
            return;
          }

          await Promise.all(
            textNodes.map(async (textNode) => {
              if (!originalTextMap.current.has(textNode)) {
                originalTextMap.current.set(textNode, textNode.nodeValue || '');
              }
              const original = originalTextMap.current.get(textNode) || '';
              const translated = await translateText(original, targetLang);
              if (translated && textNode.nodeValue !== translated) {
                textNode.nodeValue = translated;
              }
            }),
          );
        } finally {
          isApplyingRef.current = false;
        }
      },
      [translateText],
    );

    useEffect(() => {
      if (language === 'en' && !hasTranslatedRef.current) {
        return;
      }

      if (language !== 'en') {
        hasTranslatedRef.current = true;
      }

      const rafId = requestAnimationFrame(() => {
        applyTranslationToContainer(language);
      });

      const root = containerRef.current;
      if (!root || language === 'en') {
        return () => cancelAnimationFrame(rafId);
      }

      const observer = new MutationObserver(() => {
        if (!isApplyingRef.current) {
          requestAnimationFrame(() => applyTranslationToContainer(language));
        }
      });

      observer.observe(root, {
        childList: true,
        subtree: true,
      });

      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }, [language, applyTranslationToContainer]);

    const setLanguage = useCallback(
      (nextLang: string) => {
        const activeUserId = getAuthenticatedUserId();
        setUserId(activeUserId);
        setLanguageState(nextLang);
        try {
          localStorage.setItem(getPreferenceKey(activeUserId, portal), nextLang);
        } catch {
          // ignore storage errors
        }
      },
      [],
    );

    return (
      <Context.Provider
        value={{
          portal,
          language,
          setLanguage,
          containerRef,
          languages: PORTAL_LANGUAGES,
        }}
      >
        <div ref={containerRef} data-portal-translation={portal} className="contents">
          {children}
        </div>
      </Context.Provider>
    );
  };

  const usePortalTranslation = (): PortalTranslationContextValue => {
    const ctx = useContext(Context);
    if (!ctx) {
      return {
        portal,
        language: 'en',
        setLanguage: () => {},
        containerRef: { current: null },
        languages: PORTAL_LANGUAGES,
      };
    }
    return ctx;
  };

  return { Provider, usePortalTranslation, Context };
}
