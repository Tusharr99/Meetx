'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import {
  Call,
  DeviceSettings,
  VideoPreview,
} from '@stream-io/video-react-sdk';
import { Loader2, ShieldAlert, ArrowLeft, Clock } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import {
  requestToJoinMeeting,
  checkAdmissionStatus,
} from '@/actions/stream.actions';

interface WaitingRoomProps {
  call: Call;
  onAdmitted: () => void;
}

const WaitingRoom = ({ call, onAdmitted }: WaitingRoomProps) => {
  const router = useRouter();
  const { user } = useUser();
  const [isDenied, setIsDenied] = useState(false);
  const [isRequesting, setIsRequesting] = useState(true);

  const checkStatus = useCallback(async () => {
    if (!call.id || !user?.id) return;
    try {
      const result = await checkAdmissionStatus(call.id);
      if (result.status === 'approved') {
        onAdmitted();
      } else if (result.status === 'denied') {
        setIsDenied(true);
      }
    } catch {
      // Ignore background check errors
    }
  }, [call.id, user?.id, onAdmitted]);

  useEffect(() => {
    let isMounted = true;

    const sendJoinRequest = async () => {
      if (!call.id || !user?.id) return;
      try {
        const result = await requestToJoinMeeting(call.id);
        if (!isMounted) return;

        if (result.status === 'approved') {
          onAdmitted();
        } else if (result.status === 'denied') {
          setIsDenied(true);
        }
      } catch (err) {
        console.error('Failed to request join:', err);
      } finally {
        if (isMounted) setIsRequesting(false);
      }
    };

    sendJoinRequest();

    // Listen to real-time custom event on the call
    const unsubscribe = call.on('custom', (event: any) => {
      const customData = event.custom;
      if (!customData || !user?.id) return;

      if (
        (customData.type === 'join_approved' && customData.userId === user.id) ||
        (customData.type === 'join_approved_all' &&
          Array.isArray(customData.userIds) &&
          customData.userIds.includes(user.id))
      ) {
        onAdmitted();
      }

      if (customData.type === 'join_denied' && customData.userId === user.id) {
        setIsDenied(true);
      }
    });

    // Poll admission status every 2.5 seconds
    const interval = setInterval(checkStatus, 2500);

    return () => {
      isMounted = false;
      unsubscribe?.();
      clearInterval(interval);
    };
  }, [call, user?.id, onAdmitted, checkStatus]);

  if (isDenied) {
    return (
      <section className="flex-center min-h-screen w-full px-4 text-white">
        <Card className="w-full max-w-[500px] border-none bg-dark-1 p-6 py-9 text-white shadow-2xl">
          <CardContent className="flex flex-col items-center gap-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <ShieldAlert className="size-8" />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-bold text-white">
                Permission Denied
              </h1>
              <p className="text-sm text-sky-2">
                The meeting host has declined your request to join this meeting.
              </p>
            </div>
            <Button
              onClick={() => router.push('/')}
              className="mt-2 flex w-full items-center justify-center gap-2 bg-blue-1 hover:bg-blue-600"
            >
              <ArrowLeft className="size-4" />
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 sm:gap-6 p-4 text-white">
      <div className="flex flex-col items-center gap-2 text-center max-w-[92vw]">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-sky-1">
          <Clock className="size-3.5 text-blue-1" />
          Waiting Room
        </div>
        <h1 className="text-xl font-bold sm:text-3xl">
          Waiting for the host to let you in...
        </h1>
        <p className="max-w-md text-xs sm:text-sm text-sky-2">
          Only the meeting admin can give permission to join. We have notified the host of your request.
        </p>
      </div>

      {/* Video preview so guest can check camera and mic */}
      <div className="flex flex-col items-center gap-3 w-full max-w-[92vw] sm:max-w-[460px]">
        <div className="w-full overflow-hidden rounded-2xl border border-dark-3 shadow-xl bg-dark-1">
          <VideoPreview />
        </div>
        <DeviceSettings />
      </div>

      {/* Status card */}
      <Card className="w-full max-w-[92vw] sm:max-w-[440px] border border-dark-3/60 bg-dark-1/80 p-4 sm:p-5 shadow-xl backdrop-blur-sm">
        <CardContent className="flex flex-col items-center gap-4 p-0 text-center">
          <div className="flex items-center gap-3 text-sky-1">
            <Loader2 className="size-5 animate-spin text-blue-1" />
            <span className="text-sm font-medium">
              {isRequesting ? 'Sending request to host...' : 'Waiting for host approval...'}
            </span>
          </div>

          <p className="text-xs text-sky-2/80">
            You will be admitted automatically once the admin approves your request.
          </p>

          <Button
            variant="outline"
            onClick={() => router.push('/')}
            className="w-full border-dark-3 bg-dark-3 text-sm text-white hover:bg-dark-4 hover:text-white"
          >
            Cancel and Return to Home
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default WaitingRoom;
