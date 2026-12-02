'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CallControls,
  CallParticipantsList,
  CallStatsButton,
  CallingState,
  CancelCallButton,
  PaginatedGridLayout,
  ReactionsButton,
  SpeakerLayout,
  ToggleVideoPublishingButton,
  useCall,
  useCallStateHooks,
} from '@stream-io/video-react-sdk';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { Users, LayoutList, Share2, MessageSquare, MicOff, Mic } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import Loader from './Loader';
import EndCallButton from './EndCallButton';
import ShareMeetingModal from './ShareMeetingModal';
import MeetingChat from './MeetingChat';
import { useMeetingChat } from '@/hooks/useMeetingChat';
import { useToast } from './ui/use-toast';
import { cn } from '@/lib/utils';

type CallLayoutType = 'grid' | 'speaker-left' | 'speaker-right';

const MeetingRoom = () => {
  const searchParams = useSearchParams();
  const isPersonalRoom = !!searchParams.get('personal');
  const router = useRouter();
  const [layout, setLayout] = useState<CallLayoutType>('speaker-left');
  const [isMobile, setIsMobile] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  const [showChat, setShowChat] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const { user } = useUser();
  const { toast } = useToast();
  const call = useCall();
  const { useCallCallingState, useMicrophoneState } = useCallStateHooks();

  const callingState = useCallCallingState();
  const { isMute: isMicMuted, hasBrowserPermission: hasMicPermission } =
    useMicrophoneState();

  // In-call live ephemeral chat
  const { messages, unreadCount, sendMessage } = useMeetingChat(call, showChat);

  // Stable admin check using user ID
  const isMeetingOwner = Boolean(
    user?.id &&
      call?.state?.createdBy &&
      (user.id === call.state.createdBy.id ||
        (call.state?.custom as any)?.adminId === user.id)
  );

  // Enforce mic block for non-admin users (camera-only access)
  useEffect(() => {
    if (call && !isMeetingOwner && !isMicMuted) {
      call.microphone.disable().catch((err) =>
        console.error('Failed to enforce mic disable:', err)
      );
    }
  }, [call, isMeetingOwner, isMicMuted]);

  const requestMicPermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      await call?.microphone.enable();
      toast({
        title: 'Microphone Enabled',
        description: 'Audio access has been granted.',
      });
    } catch (err) {
      console.error('Microphone permission denied:', err);
      toast({
        title: 'Microphone Access Blocked',
        description:
          'Tap the Tune / Lock icon in your browser address bar → Permissions → Allow Microphone, then try again.',
        variant: 'destructive',
      });
    }
  };

  // Memoize layout component to prevent any video blinking; on mobile default to Speaker (large top tile + bottom strip like Google Meet)
  const layoutComponent = useMemo(() => {
    switch (layout) {
      case 'grid':
        return <PaginatedGridLayout />;
      case 'speaker-right':
        return (
          <SpeakerLayout
            participantsBarPosition={isMobile ? 'bottom' : 'left'}
          />
        );
      default:
        return (
          <SpeakerLayout
            participantsBarPosition={isMobile ? 'bottom' : 'right'}
          />
        );
    }
  }, [layout, isMobile]);

  if (callingState !== CallingState.JOINED) return <Loader />;

  const toggleParticipants = () => {
    setShowParticipants((prev) => {
      const next = !prev;
      if (next) setShowChat(false);
      return next;
    });
  };

  const toggleChat = () => {
    setShowChat((prev) => {
      const next = !prev;
      if (next) setShowParticipants(false);
      return next;
    });
  };

  return (
    <section className="relative h-[100dvh] w-full overflow-hidden text-white">
      {/* Admin share link dialog */}
      {call && isMeetingOwner && (
        <ShareMeetingModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          meetingId={call.id}
        />
      )}

      {/* Main Video View Area */}
      <div className="relative flex size-full items-center justify-center pb-32 sm:pb-24 pt-2">
        <div className="flex size-full max-w-[1440px] items-center justify-center px-2 sm:px-4">
          {layoutComponent}
        </div>

        {/* Participants Panel: Full-screen overlay on mobile, docked side panel on desktop */}
        <div
          className={cn(
            'hidden',
            {
              'max-sm:fixed max-sm:inset-0 max-sm:z-50 max-sm:flex max-sm:flex-col max-sm:p-4 max-sm:bg-dark-1/95 max-sm:backdrop-blur-xl sm:h-[calc(100vh-100px)] sm:w-[350px] sm:ml-2 sm:block':
                showParticipants,
            }
          )}
        >
          <CallParticipantsList onClose={() => setShowParticipants(false)} />
        </div>

        {/* In-meeting Chat Panel: Full-screen overlay on mobile, docked side panel on desktop */}
        {call && (
          <div
            className={cn(
              'hidden',
              {
                'max-sm:fixed max-sm:inset-0 max-sm:z-50 max-sm:flex max-sm:flex-col max-sm:p-2 max-sm:bg-dark-1/95 max-sm:backdrop-blur-xl sm:h-[calc(100vh-100px)] sm:w-[360px] sm:ml-2 sm:block':
                  showChat,
              }
            )}
          >
            <MeetingChat
              call={call}
              onClose={() => setShowChat(false)}
              messages={messages}
              onSendMessage={sendMessage}
            />
          </div>
        )}
      </div>

      {/* Prompt host to allow browser audio access when permission is missing */}
      {isMeetingOwner && !hasMicPermission && (
        <button
          onClick={requestMicPermission}
          className="fixed bottom-28 sm:bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/20 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md transition hover:bg-amber-500/30"
        >
          <Mic size={14} />
          Allow Audio Access
        </button>
      )}

      {/* Sleek Floating Bottom Control Bar: Admin gets full controls; non-admin gets camera-only controls */}
      <div className="fixed bottom-3 left-1/2 z-40 flex w-[95vw] sm:w-auto max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 sm:gap-3 rounded-2xl border border-dark-3/80 bg-[#121A24]/90 px-2 sm:px-4 py-2 shadow-2xl backdrop-blur-md">
        {isMeetingOwner ? (
          <CallControls onLeave={() => router.push(`/`)} />
        ) : (
          <div className="flex items-center gap-2">
            <div
              title="Microphone is disabled by host"
              className="flex size-10 cursor-not-allowed items-center justify-center rounded-full border border-red-500/40 bg-red-500/20 text-red-400"
            >
              <MicOff size={18} />
            </div>
            <ToggleVideoPublishingButton />
            <ReactionsButton />
            <CancelCallButton onLeave={() => router.push(`/`)} />
          </div>
        )}

        {/* Layout Switcher */}
        <DropdownMenu>
          <div className="flex items-center">
            <DropdownMenuTrigger className="cursor-pointer rounded-xl sm:rounded-2xl bg-[#19232d] p-2 sm:px-4 sm:py-2 hover:bg-[#4c535b] transition">
              <LayoutList size={18} className="text-white sm:size-5" />
            </DropdownMenuTrigger>
          </div>
          <DropdownMenuContent className="border-dark-1 bg-dark-1 text-white">
            {['Grid', 'Speaker-Left', 'Speaker-Right'].map((item, index) => (
              <div key={index}>
                <DropdownMenuItem
                  onClick={() => setLayout(item.toLowerCase() as CallLayoutType)}
                >
                  {item}
                </DropdownMenuItem>
                <DropdownMenuSeparator className="border-dark-1" />
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Stats button: Hidden on small screens to save valuable space */}
        <div className="hidden sm:block">
          <CallStatsButton />
        </div>

        {/* Participants Toggle Button */}
        <button
          onClick={toggleParticipants}
          title="Participants"
          className="cursor-pointer rounded-xl sm:rounded-2xl bg-[#19232d] p-2 sm:px-4 sm:py-2 hover:bg-[#4c535b] transition"
        >
          <Users size={18} className={showParticipants ? 'text-blue-1' : 'text-white sm:size-5'} />
        </button>

        {/* Live Chat Toggle Button with Unread Badge */}
        <button
          onClick={toggleChat}
          title="In-call Chat"
          className="relative flex cursor-pointer items-center gap-1.5 rounded-xl sm:rounded-2xl bg-[#19232d] p-2 sm:px-4 sm:py-2 text-white transition hover:bg-[#4c535b]"
        >
          <MessageSquare size={18} className={showChat ? 'text-blue-1' : 'text-white sm:size-5'} />
          <span className="hidden text-xs font-semibold md:inline">
            Chat
          </span>
          {unreadCount > 0 && !showChat && (
            <span className="absolute -top-1 -right-1 flex size-4 sm:size-5 items-center justify-center rounded-full bg-blue-1 text-[10px] sm:text-[11px] font-bold text-white shadow-md animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Share Link button: Admin only */}
        {isMeetingOwner && (
          <button
            onClick={() => setIsShareModalOpen(true)}
            title="Share Meeting Link (Admin Only)"
            className="flex cursor-pointer items-center gap-1.5 rounded-xl sm:rounded-2xl bg-[#19232d] p-2 sm:px-4 sm:py-2 text-white transition hover:bg-[#4c535b]"
          >
            <Share2 size={18} className="text-white sm:size-5" />
            <span className="hidden text-xs font-semibold md:inline">
              Share
            </span>
          </button>
        )}

        {!isPersonalRoom && <EndCallButton />}
      </div>
    </section>
  );
};

export default React.memo(MeetingRoom);
