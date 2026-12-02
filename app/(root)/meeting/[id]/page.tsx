'use client';

import { useEffect, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { StreamCall, StreamTheme } from '@stream-io/video-react-sdk';
import { useParams } from 'next/navigation';

import { useGetCallById } from '@/hooks/useGetCallById';
import Alert from '@/components/Alert';
import Loader from '@/components/Loader';
import MeetingSetup from '@/components/MeetingSetup';
import MeetingRoom from '@/components/MeetingRoom';
import WaitingRoom from '@/components/WaitingRoom';
import JoinRequestsManager from '@/components/JoinRequestsManager';

const MeetingPage = () => {
  const { id } = useParams();
  const { isLoaded, user } = useUser();
  const { call, isCallLoading } = useGetCallById(id);
  const [isSetupComplete, setIsSetupComplete] = useState(false);

  // Determine if current user is the meeting admin/creator
  const isAdmin = Boolean(
    user?.id &&
      call &&
      (call.state?.createdBy?.id === user.id ||
        (call.state?.custom as any)?.adminId === user.id)
  );

  // Check if current user is already in the admitted list
  const isUserAllowed = Boolean(
    isAdmin ||
      (user?.id &&
        call &&
        Array.isArray((call.state?.custom as any)?.allowedUsers) &&
        (call.state.custom as any).allowedUsers.includes(user.id))
  );

  const [isAdmitted, setIsAdmitted] = useState(isUserAllowed);

  // Keep admission state updated if call custom data changes
  useEffect(() => {
    if (isUserAllowed) {
      setIsAdmitted(true);
    }
  }, [isUserAllowed]);

  if (!isLoaded || isCallLoading) return <Loader />;

  if (!call) {
    return (
      <p className="flex h-screen w-full items-center justify-center text-3xl font-bold text-white">
        Call Not Found
      </p>
    );
  }

  // Check if user was explicitly denied
  const isDenied = Boolean(
    user?.id &&
      Array.isArray((call.state?.custom as any)?.deniedUsers) &&
      (call.state.custom as any).deniedUsers.includes(user.id)
  );

  if (isDenied) {
    return (
      <Alert
        title="The host has denied your request to join this meeting"
        iconUrl="/icons/call-ended.svg"
      />
    );
  }

  return (
    <main className="h-screen w-full">
      <StreamCall call={call}>
        <StreamTheme>
          {/* Admin receives join requests in real time, even during setup */}
          {isAdmin && <JoinRequestsManager call={call} />}

          {/* Admission Gate: Non-admin users must wait in WaitingRoom until host admits them */}
          {!isAdmitted ? (
            <WaitingRoom
              call={call}
              onAdmitted={() => setIsAdmitted(true)}
            />
          ) : !isSetupComplete ? (
            <MeetingSetup setIsSetupComplete={setIsSetupComplete} />
          ) : (
            <MeetingRoom />
          )}
        </StreamTheme>
      </StreamCall>
    </main>
  );
};

export default MeetingPage;
