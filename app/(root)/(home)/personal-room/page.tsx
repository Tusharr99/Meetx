import dynamicImport from "next/dynamic";
import Loader from "@/components/Loader";

export const dynamic = "force-dynamic";

const PersonalRoomClient = dynamicImport(
  () => import("@/components/PersonalRoomClient"),
  {
    ssr: false,
    loading: () => <Loader />,
  }
);

const PersonalRoomPage = () => {
  return <PersonalRoomClient />;
};

export default PersonalRoomPage;
