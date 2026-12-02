'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useUser } from '@clerk/nextjs';
import { Call } from '@stream-io/video-react-sdk';
import { X, Send, MessageSquare, Shield } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { LiveChatMessage } from '@/actions/stream.actions';

interface MeetingChatProps {
  call: Call;
  onClose: () => void;
  messages: LiveChatMessage[];
  onSendMessage: (text: string) => Promise<void>;
}

const MeetingChat = ({
  call,
  onClose,
  messages,
  onSendMessage,
}: MeetingChatProps) => {
  const { user } = useUser();
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom whenever messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    setInputText('');
    setIsSending(true);
    try {
      await onSendMessage(trimmed);
    } finally {
      setIsSending(false);
      // keep focus on input
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-full w-full max-w-[360px] flex-col rounded-xl border border-dark-3 bg-[#1c1f2e] text-white shadow-2xl backdrop-blur-md max-sm:fixed max-sm:inset-0 max-sm:z-50 max-sm:max-w-none max-sm:rounded-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-dark-3/80 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-blue-1/20 text-blue-1">
            <MessageSquare className="size-4 text-[#0E78F9]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-tight text-white">
              In-Call Chat
            </h2>
            <p className="text-[11px] text-sky-2">
              Temporary live messages
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-gray-400 transition hover:bg-dark-3 hover:text-white"
          title="Close chat"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 text-center text-sky-2/70 p-6">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-dark-3/60">
              <MessageSquare className="size-6 text-sky-2" />
            </div>
            <p className="text-sm font-medium text-white">No messages yet</p>
            <p className="text-xs text-sky-2 max-w-[200px]">
              Chat with everyone currently in this meeting.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = user?.id && msg.senderId === user.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1 ${
                  isMe ? 'items-end' : 'items-start'
                }`}
              >
                {/* Sender Info Header */}
                <div className="flex items-center gap-1.5 text-[11px] text-sky-2 px-1">
                  {!isMe && msg.senderImage && (
                    <div className="relative size-4 overflow-hidden rounded-full">
                      <Image
                        src={msg.senderImage}
                        alt={msg.senderName}
                        fill
                        className="object-cover"
                      />
                    </div>
                  )}
                  <span className="font-semibold text-gray-300">
                    {isMe ? 'You' : msg.senderName}
                  </span>
                  {msg.isHost && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-blue-1/20 px-1 py-0.5 text-[9px] font-bold uppercase text-blue-1">
                      <Shield className="size-2.5" />
                      Host
                    </span>
                  )}
                  <span className="text-[10px] text-gray-400 ml-1">
                    {msg.timestamp}
                  </span>
                </div>

                {/* Message Bubble */}
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words shadow-sm ${
                    isMe
                      ? 'rounded-tr-none bg-blue-1 text-white'
                      : 'rounded-tl-none bg-[#121A24] border border-dark-3 text-gray-100'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Footer */}
      <div className="border-t border-dark-3/80 p-3 bg-[#19232d]/50">
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <Input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send a message to everyone..."
            className="h-10 border-none bg-dark-3 text-xs text-white placeholder:text-gray-400 focus-visible:ring-1 focus-visible:ring-blue-1 focus-visible:ring-offset-0"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!inputText.trim() || isSending}
            className="size-10 shrink-0 bg-blue-1 text-white hover:bg-blue-600 transition disabled:opacity-50"
          >
            <Send className="size-4" />
          </Button>
        </form>
        <p className="mt-1.5 text-center text-[10px] text-sky-2/60">
          Messages disappear when this meeting ends
        </p>
      </div>
    </div>
  );
};

export default MeetingChat;
