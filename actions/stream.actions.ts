'use server';

import { currentUser } from '@clerk/nextjs/server';
import { StreamClient } from '@stream-io/node-sdk';

const STREAM_API_KEY = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const STREAM_API_SECRET = process.env.STREAM_SECRET_KEY;

export const tokenProvider = async () => {
  const user = await currentUser();

  if (!user) throw new Error('User is not authenticated');
  if (!STREAM_API_KEY) throw new Error('Stream API key secret is missing');
  if (!STREAM_API_SECRET) throw new Error('Stream API secret is missing');

  const streamClient = new StreamClient(STREAM_API_KEY, STREAM_API_SECRET);

  const expirationTime = Math.floor(Date.now() / 1000) + 3600;
  const issuedAt = Math.floor(Date.now() / 1000) - 60;

  const token = streamClient.createToken(user.id, expirationTime, issuedAt);

  return token;
};

const getStreamClient = () => {
  if (!STREAM_API_KEY) throw new Error('Stream API key is missing');
  if (!STREAM_API_SECRET) throw new Error('Stream API secret is missing');
  return new StreamClient(STREAM_API_KEY, STREAM_API_SECRET);
};

export interface JoinRequest {
  userId: string;
  name: string;
  image?: string;
  requestedAt: string;
}

export interface LiveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderImage?: string;
  text: string;
  timestamp: string;
  isHost?: boolean;
}

export interface MeetingCustomData {
  description?: string;
  adminId?: string;
  allowedUsers?: string[];
  deniedUsers?: string[];
  pendingRequests?: JoinRequest[];
  chatMessages?: LiveChatMessage[];
  [key: string]: any;
}

/**
 * Participant requests permission to join the meeting.
 * If user is admin or already allowed, returns 'approved'.
 * If user was denied, returns 'denied'.
 * Otherwise adds to pendingRequests, broadcasts custom event, and returns 'pending'.
 */
export const requestToJoinMeeting = async (callId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;

  const adminId = custom.adminId || createdById;
  const isAdmin = user.id === adminId || user.id === createdById;

  const allowedUsers = custom.allowedUsers || (adminId ? [adminId] : []);
  const deniedUsers = custom.deniedUsers || [];
  const pendingRequests = custom.pendingRequests || [];

  if (isAdmin || allowedUsers.includes(user.id)) {
    return { status: 'approved' as const, isAdmin };
  }

  if (deniedUsers.includes(user.id)) {
    return { status: 'denied' as const, isAdmin: false };
  }

  const name =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    'Guest';
  const image = user.imageUrl || '';

  const newRequest: JoinRequest = {
    userId: user.id,
    name,
    image,
    requestedAt: new Date().toISOString(),
  };

  const existingIndex = pendingRequests.findIndex((r) => r.userId === user.id);
  const updatedPending = [...pendingRequests];
  if (existingIndex >= 0) {
    updatedPending[existingIndex] = newRequest;
  } else {
    updatedPending.push(newRequest);
  }

  const updatedCustom: MeetingCustomData = {
    ...custom,
    adminId,
    allowedUsers,
    deniedUsers,
    pendingRequests: updatedPending,
  };

  await call.update({
    custom: updatedCustom,
  });

  try {
    await call.sendCustomEvent({
      type: 'join_request',
      user: newRequest,
    });
  } catch (error) {
    console.error('Failed to send join_request custom event:', error);
  }

  return { status: 'pending' as const, isAdmin: false };
};

/**
 * Checks admission status for the current user.
 */
export const checkAdmissionStatus = async (callId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;

  const adminId = custom.adminId || createdById;
  const isAdmin = user.id === adminId || user.id === createdById;

  const allowedUsers = custom.allowedUsers || (adminId ? [adminId] : []);
  const deniedUsers = custom.deniedUsers || [];
  const pendingRequests = custom.pendingRequests || [];

  if (isAdmin || allowedUsers.includes(user.id)) {
    return { status: 'approved' as const, isAdmin };
  }

  if (deniedUsers.includes(user.id)) {
    return { status: 'denied' as const, isAdmin: false };
  }

  const isPending = pendingRequests.some((r) => r.userId === user.id);
  return {
    status: isPending ? ('pending' as const) : ('not_requested' as const),
    isAdmin: false,
  };
};

/**
 * Admin admits a pending participant into the meeting.
 */
export const admitUser = async (callId: string, targetUserId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  const adminId = custom.adminId || createdById;

  // Security guard: only admin can admit users!
  if (user.id !== adminId && user.id !== createdById) {
    throw new Error('Only the meeting admin can give permission to join');
  }

  const currentAllowed = custom.allowedUsers || (adminId ? [adminId] : []);
  const updatedAllowed = Array.from(new Set([...currentAllowed, targetUserId]));
  const updatedDenied = (custom.deniedUsers || []).filter((id) => id !== targetUserId);
  const updatedPending = (custom.pendingRequests || []).filter(
    (r) => r.userId !== targetUserId
  );

  const updatedCustom: MeetingCustomData = {
    ...custom,
    adminId,
    allowedUsers: updatedAllowed,
    deniedUsers: updatedDenied,
    pendingRequests: updatedPending,
  };

  await call.update({
    custom: updatedCustom,
  });

  try {
    await call.sendCustomEvent({
      type: 'join_approved',
      userId: targetUserId,
    });
  } catch (error) {
    console.error('Failed to send join_approved custom event:', error);
  }

  return { success: true };
};

/**
 * Admin denies a pending participant from joining the meeting.
 */
export const denyUser = async (callId: string, targetUserId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  const adminId = custom.adminId || createdById;

  // Security guard: only admin can deny users!
  if (user.id !== adminId && user.id !== createdById) {
    throw new Error('Only the meeting admin can reject join requests');
  }

  const updatedAllowed = (custom.allowedUsers || []).filter((id) => id !== targetUserId);
  const updatedDenied = Array.from(new Set([...(custom.deniedUsers || []), targetUserId]));
  const updatedPending = (custom.pendingRequests || []).filter(
    (r) => r.userId !== targetUserId
  );

  const updatedCustom: MeetingCustomData = {
    ...custom,
    adminId,
    allowedUsers: updatedAllowed,
    deniedUsers: updatedDenied,
    pendingRequests: updatedPending,
  };

  await call.update({
    custom: updatedCustom,
  });

  try {
    await call.sendCustomEvent({
      type: 'join_denied',
      userId: targetUserId,
    });
  } catch (error) {
    console.error('Failed to send join_denied custom event:', error);
  }

  return { success: true };
};

/**
 * Admin admits all pending participants at once.
 */
export const admitAllUsers = async (callId: string) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  const adminId = custom.adminId || createdById;

  if (user.id !== adminId && user.id !== createdById) {
    throw new Error('Only the meeting admin can give permission to join');
  }

  const pending = custom.pendingRequests || [];
  if (pending.length === 0) return { success: true };

  const pendingIds = pending.map((r) => r.userId);
  const currentAllowed = custom.allowedUsers || (adminId ? [adminId] : []);
  const updatedAllowed = Array.from(new Set([...currentAllowed, ...pendingIds]));
  const updatedDenied = (custom.deniedUsers || []).filter((id) => !pendingIds.includes(id));

  const updatedCustom: MeetingCustomData = {
    ...custom,
    adminId,
    allowedUsers: updatedAllowed,
    deniedUsers: updatedDenied,
    pendingRequests: [],
  };

  await call.update({
    custom: updatedCustom,
  });

  try {
    await call.sendCustomEvent({
      type: 'join_approved_all',
      userIds: pendingIds,
    });
  } catch (error) {
    console.error('Failed to send join_approved_all custom event:', error);
  }

  return { success: true };
};

/**
 * Retrieves the current pending join requests for a call.
 */
export const getPendingRequests = async (callId: string): Promise<JoinRequest[]> => {
  const user = await currentUser();
  if (!user) return [];

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  return custom.pendingRequests || [];
};

/**
 * Sends a live chat message in an ongoing meeting.
 * Validates, sanitizes input, prevents sender spoofing, and persists temporarily for the active meeting session.
 */
export const sendMeetingChatMessage = async (
  callId: string,
  message: LiveChatMessage
) => {
  const user = await currentUser();
  if (!user) throw new Error('User is not authenticated');

  const text = (message.text || '').trim();
  if (!text) return { success: false };

  // Sanitize text length (cap at 1000 characters to prevent payload flooding)
  const sanitizedText = text.slice(0, 1000);

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const createdById = callResponse.call.created_by?.id;
  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  const adminId = custom.adminId || createdById;

  // Enforce verified identity on server side to prevent spoofing
  const isHost = user.id === adminId || user.id === createdById;
  const senderName =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    'Participant';

  const validatedMessage: LiveChatMessage = {
    id: message.id || crypto.randomUUID(),
    senderId: user.id, // Strictly bound to authenticated session
    senderName,
    senderImage: user.imageUrl || '',
    text: sanitizedText,
    timestamp: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    isHost,
  };

  const existingMessages = custom.chatMessages || [];
  // Keep last 100 messages for the active meeting session
  const updatedMessages = [...existingMessages.slice(-99), validatedMessage];

  await call.update({
    custom: {
      ...custom,
      chatMessages: updatedMessages,
    },
  });

  try {
    await call.sendCustomEvent({
      type: 'live_chat_message',
      message: validatedMessage,
    });
  } catch (error) {
    console.error('Failed to send live_chat_message custom event:', error);
  }

  return { success: true };
};

/**
 * Retrieves the temporary chat messages for the active meeting session.
 */
export const getMeetingChatMessages = async (
  callId: string
): Promise<LiveChatMessage[]> => {
  const user = await currentUser();
  if (!user) return [];

  const streamClient = getStreamClient();
  const call = streamClient.video.call('default', callId);
  const callResponse = await call.get();

  const custom = (callResponse.call.custom || {}) as MeetingCustomData;
  return custom.chatMessages || [];
};
