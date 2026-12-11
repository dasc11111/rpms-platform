import { RtNav } from "@/components/radioterapia/rt-nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RtNav />
      {children}
    </>
  );
}
