'use client';

import Image from 'next/image';

import { cn } from '@/lib/utils';

interface HomeCardProps {
  className?: string;
  img: string;
  title: string;
  description: string;
  handleClick?: () => void;
}

const HomeCard = ({ className, img, title, description, handleClick }: HomeCardProps) => {
  return (
    <section
      className={cn(
        'bg-orange-1 px-4 py-5 sm:py-6 flex flex-col justify-between w-full xl:max-w-[270px] min-h-[190px] sm:min-h-[260px] rounded-[14px] cursor-pointer transition-transform active:scale-[0.98]',
        className
      )}
      onClick={handleClick}
    >
      <div className="flex-center glassmorphism size-10 sm:size-12 rounded-[10px]">
        <Image src={img} alt="meeting" width={24} height={24} className="sm:size-[27px]" />
      </div>
      
      <div className="flex flex-col gap-1 sm:gap-2">
        <h1 className="text-xl sm:text-2xl font-bold">{title}</h1>
        <p className="text-sm sm:text-lg font-normal">{description}</p>
      </div>
    </section>
  );
};

export default HomeCard;
