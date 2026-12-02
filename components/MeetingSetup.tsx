'use client';
import { useEffect, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import {
  DeviceSettings,
  VideoPreview,
  useCall,
  useCallStateHooks,
} from '@stream-io/video-react-sdk';

import Alert from './Alert';
import { Button } from './ui/button';
import { useToast } from './ui/use-toast';

const MeetingSetup = ({
  setIsSetupComplete,
}: {
  setIsSetupComplete: (value: boolean) => void;
}) => {
  // https://getstream.io/video/docs/react/guides/call-and-participant-state/#call-state
  const { useCallEndedAt, useCallStartsAt, useMicrophoneState } =
    useCallStateHooks();
  const callStartsAt = useCallStartsAt();
  const callEndedAt = useCallEndedAt();
  const { hasBrowserPermission: hasMicPermission } = useMicrophoneState();
  const { toast } = useToast();
  const callTimeNotArrived =
    callStartsAt && new Date(callStartsAt) > new Date();
  const callHasEnded = !!callEndedAt;

  const call = useCall();
  const { user } = useUser();

  if (!call) {
    throw new Error(
      'useStreamCall must be used within a StreamCall component.',
    );
  }

  const isAdmin = Boolean(
    user?.id &&
      (call.state?.createdBy?.id === user.id ||
        (call.state?.custom as any)?.adminId === user.id)
  );

  // https://getstream.io/video/docs/react/ui-cookbook/replacing-call-controls/
  const [isMicCamToggled, setIsMicCamToggled] = useState(false);

  useEffect(() => {
    if (isMicCamToggled) {
      call.camera.disable();
    } else {
      call.camera.enable();
    }

    // Mic access is blocked for non-admin users; only admin can use microphone
    if (!isAdmin || isMicCamToggled) {
      call.microphone.disable();
    } else {
      call.microphone.enable();
    }
  }, [isMicCamToggled, isAdmin, call.camera, call.microphone]);

  if (callTimeNotArrived)
    return (
      <Alert
        title={`Your Meeting has not started yet. It is scheduled for ${callStartsAt.toLocaleString()}`}
      />
    );

  if (callHasEnded)
    return (
      <Alert
        title="The call has been ended by the host"
        iconUrl="/icons/call-ended.svg"
      />
    );

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 p-4 text-white">
      <h1 className="text-center text-xl sm:text-2xl font-bold">Meeting Setup</h1>
      
      {/* Video Preview with responsive bounds */}
      <div className="w-full max-w-[92vw] sm:max-w-[480px] overflow-hidden rounded-2xl border border-dark-3 shadow-2xl bg-dark-1">
        <VideoPreview />
      </div>

      {/* Controls & Settings */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 text-xs sm:text-sm">
        <label className="flex items-center justify-center gap-2 font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={isMicCamToggled}
            onChange={(e) => setIsMicCamToggled(e.target.checked)}
            className="size-4 accent-blue-1 rounded"
          />
          {isAdmin ? 'Join with mic and camera off' : 'Join with camera off'}
        </label>
        <DeviceSettings />
      </div>

      {!isAdmin ? (
        <p className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
          Microphone is disabled by host (Camera-only mode)
        </p>
      ) : (
        !hasMicPermission && (
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                const stream = await navigator.mediaDevices.getUserMedia({
                  audio: true,
                });
                stream.getTracks().forEach((track) => track.stop());
                await call.microphone.enable();
                toast({
                  title: 'Microphone Enabled',
                  description: 'Audio access granted.',
                });
              } catch {
                toast({
                  title: 'Microphone Access Blocked',
                  description:
                    'Tap the Tune / Lock icon in your browser address bar → Permissions → Allow Microphone.',
                  variant: 'destructive',
                });
              }
            }}
            className="border-amber-400/50 bg-amber-500/15 text-xs text-amber-200 hover:bg-amber-500/25"
          >
            Allow Audio Access
          </Button>
        )
      )}

      {/* Join button */}
      <Button
        className="w-full max-w-[92vw] sm:max-w-xs rounded-xl bg-green-500 hover:bg-green-600 px-6 py-3 font-semibold text-white shadow-lg transition"
        onClick={() => {
          call.join();
          setIsSetupComplete(true);
        }}
      >
        Join Meeting
      </Button>
    </div>
  );
};

export default MeetingSetup;
