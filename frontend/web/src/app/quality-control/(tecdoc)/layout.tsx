import { QcNav } from "@/components/qc-tecdoc/comun";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <QcNav />
      {children}
    </>
  );
}
