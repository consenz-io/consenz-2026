import React, { useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Aggregates all data-fetching queries for DocumentView.
 * Keeps the page component focused on UI logic only.
 */
export function useDocumentData(documentId) {
  const queryClient = useQueryClient();

  const { data: document, isLoading: docLoading } = useQuery({
    queryKey: ['document', documentId],
    queryFn: async () => {
      const docs = await base44.entities.Document.filter({ id: documentId });
      return docs && docs.length > 0 ? docs[0] : null;
    },
    enabled: !!documentId,
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 3000),
    staleTime: 5 * 60 * 1000,
  });

  const { data: topics = [], isLoading: topicsLoading } = useQuery({
    queryKey: ['topics', documentId],
    queryFn: () => base44.entities.Topic.filter({ documentId }, 'order'),
    enabled: !!documentId,
    staleTime: 30 * 1000, // 30s — topics rarely change mid-session; real-time updates come via subscriptions
    gcTime: 10 * 60 * 1000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    retry: 3,
    retryDelay: 1000,
    placeholderData: keepPreviousData,
  });

  const { data: sections = [], isLoading: sectionsLoading, isPlaceholderData: sectionsStale } = useQuery({
    queryKey: ['sections', documentId],
    queryFn: () => base44.entities.Section.filter({ documentId }, 'order', 1000),
    enabled: !!documentId,
    staleTime: 30 * 1000, // 30s — subscriptions handle real-time updates
    gcTime: 10 * 60 * 1000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    retry: 3,
    retryDelay: 1000,
    placeholderData: keepPreviousData,
  });

  const { data: suggestions = [], isLoading: suggestionsLoading, isPlaceholderData: suggestionsStale } = useQuery({
    queryKey: ['suggestions', documentId],
    queryFn: async () => {
      if (!documentId) return [];
      const results = await base44.entities.Suggestion.filter({ documentId }, '-created_date', 1000);
      return results || [];
    },
    enabled: !!documentId,
    staleTime: 30 * 1000, // 30s — subscriptions handle real-time updates
    gcTime: 10 * 60 * 1000,
    refetchOnMount: true,
    retry: 2,
    placeholderData: keepPreviousData,
  });

  // Stable key: only keyed by documentId — avoids a new query on every render
  const { data: aggregatedData } = useQuery({
    queryKey: ['documentAggregatedData', documentId],
    queryFn: async () => {
      // Reuse the section/suggestion lists the queries above already loaded.
      // Reading them from the cache instead used to miss on a cold page load
      // (both queries were still in flight), so the same 1,000 sections and
      // 1,000 suggestions — full HTML included — were downloaded a second time.
      const allSuggestions = suggestions;
      const allSections = sections;
      const suggestionIds = allSuggestions.map(s => s.id);
      const sectionIds = allSections.map(s => s.id);

      // Stage 1: fetch votes, arguments, and comments (need suggestionIds/sectionIds)
      // Combine 3 Comment.filter calls into 1 with $or — reduces API calls from 5 to 3
      const commentQuery = [
        { rootEntityType: 'document', rootEntityId: documentId },
      ];
      if (sectionIds.length > 0) commentQuery.push({ rootEntityType: 'section', rootEntityId: { $in: sectionIds } });
      if (suggestionIds.length > 0) commentQuery.push({ rootEntityType: 'suggestion', rootEntityId: { $in: suggestionIds } });

      const [votes, args, comments, sectionVotes] = await Promise.all([
        suggestionIds.length > 0
          ? base44.entities.Vote.filter({ suggestionId: { $in: suggestionIds } }).catch(() => [])
          : Promise.resolve([]),
        suggestionIds.length > 0
          ? base44.entities.Argument.filter({ suggestionId: { $in: suggestionIds } }).catch(() => [])
          : Promise.resolve([]),
        base44.entities.Comment.filter({ $or: commentQuery }).catch(() => []),
        sectionIds.length > 0
          ? base44.entities.SectionVote.filter({ sectionId: { $in: sectionIds } }).catch(() => [])
          : Promise.resolve([]),
      ]);

      // Stage 2: fetch only the user profiles that actually appear in this document's data
      // (typically 10-30 instead of 1000 globally)
      const userIds = new Set();
      const emails = new Set();
      allSuggestions.forEach(s => { if (s.created_by_id) userIds.add(s.created_by_id); });
      allSections.forEach(s => { if (s.lastEditedBy) userIds.add(s.lastEditedBy); });
      votes.forEach(v => { if (v.userId) userIds.add(v.userId); });
      comments.forEach(c => { if (c.created_by) emails.add(c.created_by); });
      // UserPublicProfile.email is a private field (owner/admin only), so
      // profiles are resolved by userId only.
      const profileQuery = [];
      if (userIds.size > 0) profileQuery.push({ userId: { $in: Array.from(userIds) } });
      const publicProfiles = profileQuery.length > 0
        ? await base44.entities.UserPublicProfile.filter({ $or: profileQuery }).catch(() => [])
        : [];

      return { votes, users: publicProfiles, publicProfiles, args, comments, sectionVotes };
    },
    // Wait for this document's own sections/suggestions. `isPlaceholderData`
    // covers the moment after switching documents, when the previous
    // document's lists are still on screen.
    enabled: !!documentId && !sectionsLoading && !suggestionsLoading && !sectionsStale && !suggestionsStale,
    staleTime: 15 * 1000,   // 15s — balances freshness with avoiding refetch on every mount
    gcTime: 5 * 60 * 1000,
    refetchOnMount: true,
  });

  // Seed individual caches from aggregatedData — only re-runs when aggregatedData changes,
  // not on every sections/suggestions reference change (avoids cascade re-runs)
  const aggregatedDataRef = React.useRef(null);
  React.useEffect(() => {
    if (!aggregatedData || !documentId) return;
    // Skip if same object reference (no change)
    if (aggregatedDataRef.current === aggregatedData) return;
    aggregatedDataRef.current = aggregatedData;

    const { comments = [], publicProfiles: profiles = [] } = aggregatedData;
    // Merge into the publicProfiles cache (don't overwrite with a partial list)
    if (profiles.length > 0) {
      queryClient.setQueryData(['publicProfiles'], (old) => {
        if (!old || old.length === 0) return profiles;
        // Merge: keep existing entries and add/update with fresh ones
        const map = new Map(old.map(p => [p.id, p]));
        profiles.forEach(p => map.set(p.id, p));
        return Array.from(map.values());
      });
    }

    // Group comments by type+id in a single pass
    const commentsByKey = new Map();
    for (const c of comments) {
      const key = `${c.rootEntityType}:${c.rootEntityId}`;
      if (!commentsByKey.has(key)) commentsByKey.set(key, []);
      commentsByKey.get(key).push(c);
    }

    queryClient.setQueryData(
      ['comments', 'document', documentId],
      commentsByKey.get(`document:${documentId}`) || []
    );

    // Seed section and suggestion comment caches from the already-grouped map
    commentsByKey.forEach((arr, key) => {
      const [type, id] = key.split(':');
      if (type === 'section') {
        queryClient.setQueryData(['comments', 'section', id], arr);
      } else if (type === 'suggestion') {
        queryClient.setQueryData(['comments', 'suggestion', id], arr);
      }
    });
  }, [aggregatedData, documentId, queryClient]);

  // Agreements — small, always needed for contributor counting. Split from
  // versions so signing an agreement doesn't refetch 100 version records.
  const { data: documentAgreements = [] } = useQuery({
    queryKey: ['documentAgreements', documentId],
    queryFn: () => base44.entities.DocumentAgreement.filter({ documentId }),
    enabled: !!documentId,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  // Versions — capped at 100 (latest first). Used for the "last update" date and
  // version count. Split from agreements so a new version doesn't refetch agreements.
  const { data: documentVersions = [] } = useQuery({
    queryKey: ['documentVersions', documentId],
    queryFn: () => base44.entities.DocumentVersion.filter({ documentId }, '-version', 100),
    enabled: !!documentId,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  // Backward-compat: keep the combined shape for consumers that read documentMetadata
  const documentMetadata = React.useMemo(() => ({
    agreements: documentAgreements,
    versions: documentVersions,
  }), [documentAgreements, documentVersions]);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    staleTime: 60 * 1000, // 1 minute — auth state doesn't change every render
  });

  // Record that the user interacted with this document — feeds the "My Documents"
  // page. Uses a ref to skip redundant checks for docs already recorded this session.
  const interactionRecordedRef = useRef(new Set());
  useEffect(() => {
    if (!user?.id || !documentId) return;
    if (interactionRecordedRef.current.has(documentId)) return;
    interactionRecordedRef.current.add(documentId);

    (async () => {
      try {
        const existing = await base44.entities.UserInteraction.filter({ userId: user.id, documentId });
        if (existing.length === 0) {
          await base44.entities.UserInteraction.create({
            userId: user.id,
            documentId,
            firstInteractionAt: new Date().toISOString(),
          });
          queryClient.invalidateQueries({ queryKey: ['userInteractions', user.id] });
        }
      } catch (e) {
        // Non-critical — silently ignore
      }
    })();
  }, [user?.id, documentId, queryClient]);

  // Close suggestions whose voting time ended. The scheduled sweep is not always
  // active, so a document load also finishes the job for its own suggestions.
  // Only fires when the loaded data actually holds an expired pending proposal.
  const expiredCloseRef = useRef(new Set());
  useEffect(() => {
    if (!user?.id || !documentId) return;
    const now = Date.now();
    const hasExpired = suggestions.some((s) =>
      s.documentId === documentId &&
      s.status === 'pending' &&
      s.timerEndsAt &&
      new Date(s.timerEndsAt).getTime() <= now
    );
    if (!hasExpired) return;

    const key = `${user.id}:${documentId}`;
    if (expiredCloseRef.current.has(key)) return;
    expiredCloseRef.current.add(key);

    base44.functions.invoke('expireDocumentSuggestions', { documentId })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['suggestions', documentId] });
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      })
      .catch((err) => console.error('[CLOSE EXPIRED SUGGESTIONS] Failed:', err));
  }, [user?.id, documentId, suggestions, queryClient]);

  const { data: isAdmin = false } = useQuery({
    queryKey: ['isAdmin', documentId, user?.id],
    queryFn: async () => {
      if (!user?.id || !documentId) return false;
      // Also check system-level admin role
      if (user.role === 'admin') return true;
      const admins = await base44.entities.DocumentAdmin.filter({ documentId, userId: user.id });
      return admins.length > 0;
    },
    enabled: !!user?.id && !!documentId,
    placeholderData: false, // Never flash as undefined — always false until resolved
  });

  const { data: groupData } = useQuery({
    queryKey: ['documentGroup', document?.groupId],
    queryFn: async () => {
      if (!document?.groupId) return null;
      const [groups, members] = await Promise.all([
        base44.entities.Group.filter({ id: document.groupId }),
        base44.entities.GroupMember.filter({ groupId: document.groupId }),
      ]);
      return { group: groups[0] || null, members };
    },
    enabled: !!document?.groupId,
    staleTime: 2 * 60 * 1000,
  });

  const allVotes = aggregatedData?.votes || [];
  const allSectionVotes = aggregatedData?.sectionVotes || [];
  const publicProfiles = aggregatedData?.publicProfiles || [];
  const allComments = aggregatedData?.comments || [];


  // Wait for document AND both topics+sections before showing content.
  // With keepPreviousData, isLoading stays false during refetch (good — no flicker).
  // On a fresh documentId (navigation between docs), isLoading will be true until first data arrives.
  const isInitialLoading = docLoading || topicsLoading || sectionsLoading;

  return {
    document, topics, sections, suggestions,
    aggregatedData, allVotes, allSectionVotes, publicProfiles, allComments,
    documentAgreements, documentVersions,
    documentMetadata,
    user, isAdmin, groupData,
    isInitialLoading,
    suggestionsLoading, sectionsLoading,
  };
}