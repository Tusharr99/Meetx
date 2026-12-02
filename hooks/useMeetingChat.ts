import { useState, useEffect, useCallback } from 'react';
import { Call } from '@stream-io/video-react-sdk';
import { useUser } from '@clerk/nextjs';
import { useToast } from '@/components/ui/use-toast';
import {
  LiveChatMessage,
  sendMeetingChatMessage,
  getMeetingChatMessages,
} from '@/actions/stream.actions';

export const useMeetingChat = (call: Call | undefined, isChatOpen: boolean) => {
  const { user } = useUser();
  const { toast } = useToast();
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Clear unread count when user opens chat
  useEffect(() => {
    if (isChatOpen) {
      setUnreadCount(0);
    }
  }, [isChatOpen]);

  // Load existing messages for this active session on mount
  useEffect(() => {
    if (!call?.id) return;

    let isMounted = true;
    const fetchSessionMessages = async () => {
      try {
        const history = await getMeetingChatMessages(call.id);
        if (isMounted && history && history.length > 0) {
          setMessages(history);
        }
      } catch (err) {
        console.error('Failed to load meeting chat history:', err);
      }
    };

    fetchSessionMessages();

    return () => {
      isMounted = false;
    };
  }, [call?.id]);

  // Subscribe to real-time live_chat_message custom events
  useEffect(() => {
    if (!call) return;

    const unsubscribe = call.on('custom', (event: any) => {
      const customData = event.custom;
      if (!customData || customData.type !== 'live_chat_message') return;

      const newMsg: LiveChatMessage = customData.message;
      if (!newMsg || !newMsg.id) return;

      setMessages((prev) => {
        // Prevent duplicate if already added locally
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });

      // If message is from someone else and chat is closed, increment unread and notify
      if (user?.id && newMsg.senderId !== user.id) {
        if (!isChatOpen) {
          setUnreadCount((prev) => prev + 1);
          toast({
            title: `Message from ${newMsg.senderName}`,
            description:
              newMsg.text.length > 45
                ? `${newMsg.text.substring(0, 45)}...`
                : newMsg.text,
          });
        }
      }
    });

    return () => {
      unsubscribe?.();
    };
  }, [call, user?.id, isChatOpen, toast]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!call?.id || !user?.id || !text.trim()) return;

      const isHost = Boolean(
        call.state.createdBy && call.state.createdBy.id === user.id
      );

      const senderName =
        [user.firstName, user.lastName].filter(Boolean).join(' ') ||
        user.username ||
        'Participant';

      const newMsg: LiveChatMessage = {
        id: crypto.randomUUID(),
        senderId: user.id,
        senderName,
        senderImage: user.imageUrl || '',
        text: text.trim(),
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        isHost,
      };

      // Optimistic local update so sender sees it instantly
      setMessages((prev) => [...prev, newMsg]);

      // 1. Instant real-time broadcast via Stream Call custom event
      try {
        await call.sendCustomEvent({
          type: 'live_chat_message',
          message: newMsg,
        });
      } catch (err) {
        console.warn('Direct sendCustomEvent failed, relying on server sync:', err);
      }

      // 2. Persist in call custom data for current session
      try {
        await sendMeetingChatMessage(call.id, newMsg);
      } catch (err) {
        console.error('Failed to sync chat message with server:', err);
      }
    },
    [call, user]
  );

  return {
    messages,
    unreadCount,
    sendMessage,
  };
};
