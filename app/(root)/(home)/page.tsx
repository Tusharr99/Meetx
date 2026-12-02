import MeetingTypeList from '@/components/MeetingTypeList';

const Home = () => {
  const now = new Date();

  const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const date = (new Intl.DateTimeFormat('en-US', { dateStyle: 'full' })).format(now);

  return (
    <section className="flex size-full flex-col gap-5 text-white">
      <div className="h-[220px] sm:h-[303px] w-full rounded-[16px] sm:rounded-[20px] bg-hero bg-cover shadow-xl">
        <div className="flex h-full flex-col justify-between p-4 sm:p-8 lg:p-11">
          <h2 className="glassmorphism max-w-[220px] sm:max-w-[273px] rounded py-1 sm:py-2 text-center text-xs sm:text-base font-normal">
            Upcoming Meeting at: 12:30 PM
          </h2>
          <div className="flex flex-col gap-1 sm:gap-2">
            <h1 className="text-3xl font-extrabold sm:text-5xl lg:text-7xl">{time}</h1>
            <p className="text-xs sm:text-lg font-medium text-sky-1 lg:text-2xl">{date}</p>
          </div>
        </div>
      </div>

      <MeetingTypeList />
    </section>
  );
};

export default Home;
