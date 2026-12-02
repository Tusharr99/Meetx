'use client';

import { useState } from 'react';
import { Copy, Check, Share2, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useToast } from './ui/use-toast';

interface ShareMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  meetingId: string;
  onJoinMeeting?: () => void;
}

const ShareMeetingModal = ({
  isOpen,
  onClose,
  meetingId,
  onJoinMeeting,
}: ShareMeetingModalProps) => {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_BASE_URL || '';

  const meetingLink = `${origin}/meeting/${meetingId}`;

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(meetingLink);
      setCopied(true);
      toast({
        title: 'Link Copied!',
        description: 'Meeting invitation link copied to clipboard.',
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: 'Failed to copy',
        description: 'Please copy the link manually.',
        variant: 'destructive',
      });
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Join my meeting on Meetx',
          text: 'Here is the link to join the meeting:',
          url: meetingLink,
        });
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          copyToClipboard();
        }
      }
    } else {
      copyToClipboard();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex w-full max-w-[520px] flex-col gap-6 border-none bg-dark-1 px-6 py-8 text-white sm:rounded-2xl">
        <DialogHeader className="flex flex-col gap-2 text-center sm:text-left">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-1/20 p-2.5 text-blue-1">
              <Share2 className="size-6 text-[#0E78F9]" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold sm:text-2xl">
                Share Meeting Link
              </DialogTitle>
              <DialogDescription className="text-sm text-sky-2">
                Invite others to join your meeting
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Security badge explaining admin permissions */}
        <div className="flex items-start gap-3 rounded-xl border border-blue-1/30 bg-blue-1/10 p-3.5 text-xs text-sky-1 sm:text-sm">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-blue-1" />
          <p className="leading-relaxed">
            <strong className="text-white">Admin Control:</strong> Only you as the host can share this link and approve participant join requests. Others will wait in the lobby until you admit them.
          </p>
        </div>

        {/* Link Input & Copy */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-sky-2">
            Meeting Link
          </label>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={meetingLink}
              className="border-none bg-dark-3 text-sm text-gray-200 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <Button
              onClick={copyToClipboard}
              className="flex items-center gap-1.5 bg-blue-1 px-4 font-medium transition-all hover:bg-blue-600"
            >
              {copied ? (
                <>
                  <Check className="size-4" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  <span>Copy</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <Button
              onClick={handleShare}
              variant="outline"
              className="border-dark-3 bg-dark-3 text-white hover:bg-dark-4 hover:text-white"
            >
              <Share2 className="mr-2 size-4" />
              Share via App...
            </Button>
          )}

          {onJoinMeeting ? (
            <Button
              onClick={onJoinMeeting}
              className="bg-blue-1 font-semibold hover:bg-blue-600"
            >
              Join Meeting Now
            </Button>
          ) : (
            <Button
              onClick={onClose}
              className="bg-blue-1 font-semibold hover:bg-blue-600"
            >
              Done
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ShareMeetingModal;
