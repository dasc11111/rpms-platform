import { MnNav } from "@/components/nuclear-medicine/mn-nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MnNav />
      {children}
    </>
  );
}
