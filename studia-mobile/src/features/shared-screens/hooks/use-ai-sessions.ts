// use-ai-sessions.ts — the AI chat history: the caller's past conversations, and deleting one.
// The list is invalidated by ai-chat-store after every reply, so a new conversation shows up in it.
import { useCallback } from "react";

import { queryCache, TTL } from "@/core/data/cache/query-cache";
import { useMutation } from "@/core/data/repository/use-mutation";
import { useQuery } from "@/core/data/repository/use-query";
import { aiChatRepository, type ChatSession } from "@/features/shared-screens/data/ai-chat-repository";

/** Per account: sign-out clears the query cache. */
export const AI_SESSIONS_KEY = "ai/sessions";

const fetchSessions = () => aiChatRepository.listSessions();

export function useAiSessions(enabled: boolean) {
  return useQuery(AI_SESSIONS_KEY, fetchSessions, { ttlMs: TTL.static, enabled });
}

export function useDeleteAiSession() {
  const remove = useCallback((session: ChatSession) => aiChatRepository.deleteSession(session.id), []);
  return useMutation(remove, {
    optimistic: {
      key: AI_SESSIONS_KEY,
      apply: (session: ChatSession) => {
        const current = queryCache.getEntry<ChatSession[]>(AI_SESSIONS_KEY)?.data ?? [];
        queryCache.set(AI_SESSIONS_KEY, current.filter((s) => s.id !== session.id), TTL.static);
      },
    },
    invalidate: () => AI_SESSIONS_KEY,
  });
}
