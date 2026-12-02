'use client';

import { useEffect, useState, useCallback } from 'react';
import { Call } from '@stream-io/video-react-sdk';
import { useUser } from '@clerk/nextjs';
import Image from 'next/image';
import { Check, X, Users, UserCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from './ui/button';
import { useToast } from './ui/use-toast';
import {
  admitUser,
  denyUser,
  admitAllUsers,
  getPendingRequests,
  JoinRequest,
} from '@/actions/stream.actions';

interface JoinRequestsManagerProps {
  call: Call;
}

const JoinRequestsManager = ({ call }: JoinRequestsManagerProps) => {
  const { toast } = useToast();
  const { user } = useUser();

  // Stable admin check using Clerk user id without subscribing to audio/speaking state
  const isMeetingOwner = Boolean(
    user?.id &&
      call?.state?.createdBy &&
      user.id === call.state.createdBy.id
  );

  const [pendingRequests, setPendingRequests] = useState<JoinRequest[]>([]);
  const [processingUserIds, setProcessingUserIds] = useState<Record<string, boolean>>({});
  const [isExpanded, setIsExpanded] = useState(false);

  // Sync pending requests from server, updating state ONLY if items actually changed
  const fetchPending = useCallback(async () => {
    if (!call.id || !isMeetingOwner) return;
    try {
      const requests = (await getPendingRequests(call.id)) || [];
      setPendingRequests((prev) => {
        if (
          prev.length === requests.length &&
          prev.every((p, idx) => p.userId === requests[idx]?.userId)
        ) {
          return prev;
        }
        return requests;
      });
    } catch {
      // Ignore background sync errors
    }
  }, [call.id, isMeetingOwner]);

  useEffect(() => {
    if (!isMeetingOwner) return;

    fetchPending();

    // Subscribe to real-time custom events on the call
    const unsubscribe = call.on('custom', (event: any) => {
      const customData = event.custom;
      if (!customData) return;

      if (customData.type === 'join_request' && customData.user) {
        const newUser: JoinRequest = customData.user;
        setPendingRequests((prev) => {
          if (prev.some((r) => r.userId === newUser.userId)) return prev;
          return [...prev, newUser];
        });

        toast({
          title: 'Permission Request',
          description: `${newUser.name} wants to join the meeting.`,
        });
      }

      if (customData.type === 'join_approved' && customData.userId) {
        setPendingRequests((prev) =>
          prev.filter((r) => r.userId !== customData.userId)
        );
      }

      if (customData.type === 'join_denied' && customData.userId) {
        setPendingRequests((prev) =>
          prev.filter((r) => r.userId !== customData.userId)
        );
      }

      if (customData.type === 'join_approved_all' && customData.userIds) {
        setPendingRequests((prev) =>
          prev.filter((r) => !customData.userIds.includes(r.userId))
        );
      }
    });

    // Backup polling every 5 seconds (with change detection to avoid idle re-renders)
    const interval = setInterval(fetchPending, 5000);

    return () => {
      unsubscribe?.();
      clearInterval(interval);
    };
  }, [call, isMeetingOwner, fetchPending, toast]);

  if (!isMeetingOwner || pendingRequests.length === 0) {
    return null;
  }

  const handleAdmit = async (targetUserId: string, name: string) => {
    setProcessingUserIds((prev) => ({ ...prev, [targetUserId]: true }));
    try {
      await admitUser(call.id, targetUserId);
      setPendingRequests((prev) => prev.filter((r) => r.userId !== targetUserId));
      toast({
        title: 'Admitted',
        description: `${name} has been admitted to the meeting.`,
      });
    } catch (error: any) {
      toast({
        title: 'Error admitting user',
        description: error.message || 'Something went wrong',
        variant: 'destructive',
      });
    } finally {
      setProcessingUserIds((prev) => ({ ...prev, [targetUserId]: false }));
    }
  };

  const handleDeny = async (targetUserId: string, name: string) => {
    setProcessingUserIds((prev) => ({ ...prev, [targetUserId]: true }));
    try {
      await denyUser(call.id, targetUserId);
      setPendingRequests((prev) => prev.filter((r) => r.userId !== targetUserId));
      toast({
        title: 'Denied',
        description: `${name}'s request to join was declined.`,
      });
    } catch (error: any) {
      toast({
        title: 'Error denying user',
        description: error.message || 'Something went wrong',
        variant: 'destructive',
      });
    } finally {
      setProcessingUserIds((prev) => ({ ...prev, [targetUserId]: false }));
    }
  };

  const handleAdmitAll = async () => {
    try {
      await admitAllUsers(call.id);
      setPendingRequests([]);
      toast({
        title: 'All Admitted',
        description: 'All waiting participants were admitted.',
      });
    } catch (error: any) {
      toast({
        title: 'Error admitting participants',
        description: error.message || 'Something went wrong',
        variant: 'destructive',
      });
    }
  };

  // Single user pending view
  if (pendingRequests.length === 1 && !isExpanded) {
    const req = pendingRequests[0];
    const isBusy = processingUserIds[req.userId];

    return (
      <div className="fixed top-5 left-1/2 z-50 flex w-[92%] max-w-[500px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-blue-500/40 bg-[#121A24]/95 px-4 py-3 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-300">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative size-10 shrink-0 overflow-hidden rounded-full border border-sky-400/40 bg-dark-3">
            {req.image ? (
              <Image src={req.image} alt={req.name} fill className="object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center font-bold text-white">
                {req.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {req.name}
            </p>
            <p className="text-xs text-sky-2">wants to join this call</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() => handleAdmit(req.userId, req.name)}
            className="flex items-center gap-1 bg-green-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-700"
          >
            <Check className="size-3.5" />
            Admit
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => handleDeny(req.userId, req.name)}
            className="flex items-center gap-1 border-red-500/50 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500 hover:text-white"
          >
            <X className="size-3.5" />
            Deny
          </Button>
        </div>
      </div>
    );
  }

  // Multiple users pending view
  return (
    <div className="fixed top-5 left-1/2 z-50 flex w-[92%] max-w-[540px] -translate-x-1/2 flex-col rounded-2xl border border-blue-500/40 bg-[#121A24]/95 p-3.5 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-blue-1/20 text-blue-1">
            <Users className="size-5 text-[#0E78F9]" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">
              {pendingRequests.length} {pendingRequests.length === 1 ? 'person' : 'people'} waiting to join
            </p>
            <p className="text-xs text-sky-2">Admin permission required</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleAdmitAll}
            className="flex items-center gap-1 bg-green-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-700"
          >
            <UserCheck className="size-3.5" />
            Admit All
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="p-1.5 text-sky-2 hover:bg-dark-3 hover:text-white"
          >
            {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </Button>
        </div>
      </div>

      {isExpanded && (
        <div className="mt-3 flex max-h-56 flex-col gap-2 overflow-y-auto border-t border-dark-3/60 pt-2">
          {pendingRequests.map((req) => {
            const isBusy = processingUserIds[req.userId];
            return (
              <div
                key={req.userId}
                className="flex items-center justify-between gap-2 rounded-xl bg-dark-3/50 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="relative size-8 shrink-0 overflow-hidden rounded-full border border-sky-400/40 bg-dark-3">
                    {req.image ? (
                      <Image src={req.image} alt={req.name} fill className="object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs font-bold text-white">
                        {req.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <span className="truncate text-xs font-medium text-white">
                    {req.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleAdmit(req.userId, req.name)}
                    className="h-7 bg-green-600 px-2.5 text-xs font-semibold text-white hover:bg-green-700"
                  >
                    <Check className="size-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => handleDeny(req.userId, req.name)}
                    className="h-7 border-red-500/50 bg-red-500/10 px-2.5 text-xs font-semibold text-red-300 hover:bg-red-500 hover:text-white"
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default JoinRequestsManager;
