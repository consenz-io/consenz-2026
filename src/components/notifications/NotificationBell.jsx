import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/components/LanguageContext";
import VirtualizedNotificationsList from "./VirtualizedNotificationsList";
import { filterDeletedSuggestionNotifications } from "./filterDeletedSuggestionNotifications";
import { formatRelativeTime } from "@/components/utils/dateFormatter";

// Validate actionUrl before navigation — same-origin relative paths only.
// Prevents javascript:/data: URIs, protocol-relative //evil.com values, AND
// absolute http(s) URLs from redirecting users to attacker-controlled
// phishing sites via forged notifications (Notification create is open).
// Matches the isSafeUrl check used in browserNotifications.jsx.
const isSafeUrl = (url) => {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.includes('\\')) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return false;
};

export default function NotificationBell({ user }) {
  const { t, isRTL, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // All hooks must be called before any conditional returns
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: async () => {
      const notifs = await base44.entities.Notification.filter({ userId: user.id }, '-created_date', 50);
      // Hide notifications whose linked suggestion was deleted
      return await filterDeletedSuggestionNotifications(notifs);
    },
    enabled: !!user?.id,
    staleTime: Infinity, // Real-time via subscription
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  // Refs for subscription callbacks — avoid stale closures without re-subscribing.
  // notificationIdsRef is a Set for O(1) lookup instead of O(n) .some() scan.
  const notificationsRef = React.useRef(notifications);
  const notificationIdsRef = React.useRef(new Set());
  React.useEffect(() => {
    notificationsRef.current = notifications;
    notificationIdsRef.current = new Set(notifications.map(n => n.id));
  }, [notifications]);

  // Real-time subscription for notifications — stable deps prevent subscribe→invalidate→resubscribe loop
  React.useEffect(() => {
    if (!user?.id) return;

    // Debounced to prevent rate limits
    let notifTimer;
    const unsubscribe = base44.entities.Notification.subscribe((event) => {
      if (event.data?.userId === user.id || (event.type === 'update' && notificationIdsRef.current.has(event.id))) {
        clearTimeout(notifTimer);
        notifTimer = setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        }, 800);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id, queryClient]);

  // When a suggestion is deleted, its notifications stay stored but must drop
  // out of the feed — refresh so the deletion is reflected immediately.
  React.useEffect(() => {
    if (!user?.id) return;

    let deleteTimer;
    const unsubscribe = base44.entities.Suggestion.subscribe((event) => {
      if (event?.type !== 'delete') return;
      clearTimeout(deleteTimer);
      deleteTimer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
      }, 300);
    });

    return () => {
      unsubscribe();
      clearTimeout(deleteTimer);
    };
  }, [user?.id, queryClient]);

  const markAsReadMutation = useMutation({
    mutationFn: (notificationId) => base44.entities.Notification.update(notificationId, { read: true }),
    // Narrow invalidation to this user's notifications only — the broad
    // ['notifications'] key invalidated every user's notification cache.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const unreadNotifications = notifications.filter(n => !n.read);
      if (unreadNotifications.length === 0) return;
      await base44.entities.Notification.bulkUpdate(
        unreadNotifications.map(n => ({ id: n.id, read: true }))
      );
    },
    // Optimistic: the badge must drop to zero the moment the bell is opened,
    // not after the round-trip.
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications', user.id] });
      const previous = queryClient.getQueryData(['notifications', user.id]);
      queryClient.setQueryData(['notifications', user.id], (old) =>
        Array.isArray(old) ? old.map(n => (n.read ? n : { ...n, read: true })) : old
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notifications', user.id], context.previous);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
    },
  });

  // Opening the bell clears the unread badge: everything currently listed is
  // marked as read on every open. The ref stops the post-mutation refetch from
  // firing the mutation a second time for the same opening.
  const clearedOnThisOpenRef = React.useRef(false);
  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      clearedOnThisOpenRef.current = false;
      return;
    }
    if (clearedOnThisOpenRef.current) return;
    clearedOnThisOpenRef.current = true;
    if (notifications.some(n => !n.read)) {
      markAllAsReadMutation.mutate();
    }
  };

  const deleteNotificationMutation = useMutation({
    mutationFn: (notificationId) => base44.entities.Notification.delete(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
    },
  });

  const unreadCount = React.useMemo(() => notifications.filter(n => !n.read).length, [notifications]);

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'vote_on_suggestion':
      case 'new_vote_on_suggestion':
        return '👍';
      case 'suggestion_accepted':
        return '✅';
      case 'suggestion_rejected':
        return '❌';
      case 'suggestion_comment':
      case 'section_comment':
      case 'document_comment':
      case 'comment_reply':
        return '💬';
      case 'suggestion_expiring':
        return '⏰';
      case 'suggestion_reopened':
        return '🔄';
      case 'new_suggestion_in_followed_document':
        return '📝';
      case 'section_deleted':
        return '🗑️';
      case 'points_received':
        return '🪙';
      case 'points_granted':
        return '🎁';
      case 'badge_earned':
        return '🏅';
      default:
        return '🔔';
    }
  };

  const formatTimeAgo = (date) => {
    return formatRelativeTime(date);
  };

  const handleNotificationClick = async (notification) => {
    try {
      // Close the popover immediately
      setOpen(false);
      
      // Mark as read (in background, don't wait)
      if (!notification.read) {
        markAsReadMutation.mutate(notification.id);
      }
      
      // For suggestion_accepted and section_deleted notifications, navigate to suggestion detail.
      // Only when relatedEntityType is 'suggestion' — admin edit notifications use
      // type 'suggestion_accepted' but with relatedEntityType 'document', and should
      // fall through to the actionUrl handler below.
      if (notification.relatedEntityType === 'suggestion' &&
          (notification.type === 'suggestion_accepted' || notification.type === 'section_deleted')
          && notification.relatedEntityId) {
        setTimeout(() => {
          navigate(`/suggestiondetail?id=${notification.relatedEntityId}`);
        }, 100);
        return;
      }

      // Navigate only if we have a valid actionUrl
      if (notification.actionUrl && typeof notification.actionUrl === 'string' && notification.actionUrl.length > 0) {
        // Normalize legacy kebab-case URLs that were stored in DB before the fix
        const normalizeUrl = (url) => {
          return url
            .replace(/\/document-view(\?|#|$)/, '/documentview$1')
            .replace(/\/suggestion-detail(\?|#|$)/, '/suggestiondetail$1')
            .replace(/\/my-documents(\?|#|$)/, '/mydocuments$1')
            .replace(/\/create-document(\?|#|$)/, '/createdocument$1')
            .replace(/\/document-admin(\?|#|$)/, '/documentadmin$1')
            .replace(/\/document-clean-view(\?|#|$)/, '/documentcleanview$1')
            .replace(/\/document-comments(\?|#|$)/, '/documentcomments$1')
            .replace(/\/section-history(\?|#|$)/, '/sectionhistory$1')
            .replace(/\/understanding-consensus(\?|#|$)/, '/understandingconsensus$1')
            .replace(/\/group-view(\?|#|$)/, '/groupview$1')
            .replace(/\/create-group(\?|#|$)/, '/creategroup$1')
            .replace(/\/learn-more(\?|#|$)/, '/learnmore$1')
            .replace(/\/email-logs(\?|#|$)/, '/emaillogs$1');
        };
        const normalizedUrl = normalizeUrl(notification.actionUrl);
        // Reject non-http schemes and protocol-relative URLs before navigation
        if (!isSafeUrl(normalizedUrl)) {
          console.warn('[NOTIFICATION] Blocked unsafe actionUrl:', notification.actionUrl);
          return;
        }
        // Small delay to ensure popover closes smoothly
        setTimeout(() => {
          try {
            navigate(normalizedUrl);
          } catch (navError) {
            console.error('[NAVIGATION ERROR] React Router failed:', navError);
            window.location.href = normalizedUrl;
          }
        }, 100);
      }
    } catch (error) {
      console.error('[NOTIFICATION CLICK ERROR]', error);
      setOpen(false); // Ensure popover closes even on error
    }
  };

  // Conditional return AFTER all hooks
  if (!user) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 bg-red-500 animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className={`w-[95vw] max-w-md p-0 ${isRTL ? 'ml-2' : 'mr-2'}`} align={isRTL ? 'start' : 'end'}>
        <div className="flex items-center justify-between p-3 md:p-4 border-b">
          <h3 className="font-semibold text-sm md:text-base">
            {language === 'he' ? 'התראות' : language === 'ar' ? 'الإشعارات' : 'Notifications'}
          </h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markAllAsReadMutation.mutate()}
              disabled={markAllAsReadMutation.isPending}
              className="text-xs md:text-sm h-8"
            >
              {language === 'he' ? 'סמן הכל כנקרא' : language === 'ar' ? 'تعليم الكل كمقروء' : 'Mark all as read'}
            </Button>
          )}
        </div>
        <div className="max-h-[60vh] md:max-h-96 overflow-y-auto p-3 md:p-4">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <Bell className="w-12 h-12 mx-auto mb-2 opacity-30" />
              <p>{language === 'he' ? 'אין התראות חדשות' : language === 'ar' ? 'لا إشعارات جديدة' : 'No new notifications'}</p>
            </div>
          ) : (
            <VirtualizedNotificationsList
              notifications={notifications}
              onMarkAsRead={(id) => markAsReadMutation.mutate(id)}
              onDelete={(id) => deleteNotificationMutation.mutate(id)}
              onNotificationClick={handleNotificationClick}
              isRTL={isRTL}
              language={language}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}