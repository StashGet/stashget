import { StashShell } from "@/components/layout/StashShell";
import "./globals.css";

export const metadata = { title: "Stash · Downloads", icons: { icon: "/favicon.svg" } };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en"><body><StashShell>{children}</StashShell></body></html>;
}
