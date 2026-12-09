import { TransportShell } from "@/components/transport/transport-shell";

export default function TransportLayout({ children }: { children: React.ReactNode }) {
  return <TransportShell>{children}</TransportShell>;
}
