'use client';
import { useEffect, useState } from 'react';
import {
  DeviceSettings,
  VideoPreview,
  useCall,
  useCallStateHooks,
} from '@stream-io/video-react-sdk';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';

import Alert from './Alert';
import { Button } from './ui/button';
import { useToast } from './ui/use-toast';

const MeetingSetup = ({
  setIsSetupComplete,
}: {
  setIsSetupComplete: (value: boolean) => void;
}) => {
  const { useCallEndedAt, useCallStartsAt, useMicrophoneState, useCameraState } =
    useCallStateHooks();
  const callStartsAt = useCallStartsAt();
  const callEndedAt = useCallEndedAt();
  const { hasBrowserPermission: hasMicPermission } = useMicrophoneState();
  const { hasBrowserPermission: hasCamPermission } = useCameraState();
  const { toast } = useToast();

  const callTimeNotArrived =
    callStartsAt && new Date(callStartsAt) > new Date();
  const callHasEnded = !!callEndedAt;

  const call = useCall();

  if (!call) {
    throw new Error(
      'useStreamCall must be used within a StreamCall component.',
    );
  }

  // Separate camera and microphone toggles (all admitted users can control both)
  const [isCamOn, setIsCamOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);

  // Auto-enable only if browser permission is already granted (avoids silent block on mobile)
  useEffect(() => {
    const syncGrantedDevices = async () => {
      try {
        if (navigator.permissions) {
          const [camPerm, micPerm] = await Promise.all([
            navigator.permissions.query({ name: 'camera' as PermissionName }).catch(() => null),
            navigator.permissions.query({ name: 'microphone' as PermissionName }).catch(() => null),
          ]);
          if (camPerm?.state === 'granted') {
            await call.camera.enable().catch(() => {});
            setIsCamOn(true);
          }
          if (micPerm?.state === 'granted') {
            await call.microphone.enable().catch(() => {});
            setIsMicOn(true);
          }
        }
      } catch {
        // Fallback: user toggles manually on click
      }
    };
    syncGrantedDevices();
  }, [call.camera, call.microphone]);

  const handleToggleCam = async () => {
    if (!isCamOn || !hasCamPermission) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        await call.camera.enable();
        setIsCamOn(true);
      } catch (err: any) {
        setIsCamOn(false);
        const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
        toast({
          title: isDenied ? 'Camera Permission Blocked in Browser' : 'Camera Unavailable',
          description: isDenied
            ? 'Chrome saved "Block" for this site. Tap ⋮ (top-right) → ⓘ → Permissions → Allow Camera, then reload.'
            : err?.message || 'Could not access camera device.',
          variant: 'destructive',
        });
      }
    } else {
      await call.camera.disable();
      setIsCamOn(false);
    }
  };

  const handleToggleMic = async () => {
    if (!isMicOn || !hasMicPermission) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        await call.microphone.enable();
        setIsMicOn(true);
        toast({
          title: 'Microphone Ready',
          description: 'Audio access granted.',
        });
      } catch (err: any) {
        setIsMicOn(false);
        const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
        toast({
          title: isDenied ? 'Microphone Permission Blocked in Browser' : `Microphone Error (${err?.name || 'Unknown'})`,
          description: isDenied
            ? `Browser reported ${err?.name}. Check Chrome site permissions & Android Settings → Apps → Chrome → Permissions → Microphone.`
            : err?.message || 'Could not access microphone device.',
          variant: 'destructive',
        });
      }
    } else {
      await call.microphone.disable();
      setIsMicOn(false);
    }
  };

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
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-5 p-4 text-white">
      <div className="text-center">
        <h1 className="text-xl sm:text-2xl font-bold">Ready to join?</h1>
        <p className="mt-1 text-xs sm:text-sm text-sky-1/80">
          Set your camera and microphone before entering
        </p>
      </div>

      {/* Google Meet style Video Preview with overlaid circular Camera & Mic buttons */}
      <div className="relative w-full max-w-[92vw] sm:max-w-[460px] overflow-hidden rounded-3xl border border-dark-3 bg-dark-1 shadow-2xl">
        <VideoPreview />

        <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4">
          <button
            type="button"
            onClick={handleToggleCam}
            title={isCamOn ? 'Turn off camera' : 'Turn on camera'}
            className={`flex size-12 items-center justify-center rounded-full border shadow-lg transition ${
              isCamOn && hasCamPermission
                ? 'border-white/25 bg-[#19232d]/90 text-white hover:bg-[#2a3644]'
                : 'border-red-400/50 bg-red-500 text-white hover:bg-red-600'
            }`}
          >
            {isCamOn && hasCamPermission ? <Video size={20} /> : <VideoOff size={20} />}
          </button>

          <button
            type="button"
            onClick={handleToggleMic}
            title={isMicOn && hasMicPermission ? 'Mute microphone' : 'Turn on microphone / Allow access'}
            className={`flex size-12 items-center justify-center rounded-full border shadow-lg transition ${
              isMicOn && hasMicPermission
                ? 'border-white/25 bg-[#19232d]/90 text-white hover:bg-[#2a3644]'
                : 'border-red-400/50 bg-red-500 text-white hover:bg-red-600'
            }`}
          >
            {isMicOn && hasMicPermission ? <Mic size={20} /> : <MicOff size={20} />}
          </button>
        </div>
      </div>

      {/* Permission helper if browser blocked mic or camera */}
      {(!hasMicPermission || !hasCamPermission) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {!hasMicPermission && (
            <button
              type="button"
              onClick={handleToggleMic}
              className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              Allow Microphone Access
            </button>
          )}
          {!hasCamPermission && (
            <button
              type="button"
              onClick={handleToggleCam}
              className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              Allow Camera Access
            </button>
          )}
        </div>
      )}

      {/* Device settings & Join button */}
      <div className="flex flex-col items-center gap-3 w-full max-w-[92vw] sm:max-w-xs">
        <div className="flex items-center justify-center gap-2 text-xs text-sky-1">
          <DeviceSettings />
          <span>Audio & Video Settings</span>
        </div>

        <Button
          className="w-full rounded-full bg-blue-1 hover:bg-blue-600 px-8 py-6 text-base font-semibold text-white shadow-xl transition"
          onClick={() => {
            call.join();
            setIsSetupComplete(true);
          }}
        >
          Join Meeting
        </Button>
      </div>
    </div>
  );
};

export default MeetingSetup;
