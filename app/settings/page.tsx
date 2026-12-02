import type { Metadata } from "next";
import { SettingsView } from "@/src/components/SettingsView";

export const metadata: Metadata = {
  title: "Settings",
  description: "Connect your Gemini API key, set house defaults and manage saved Projukti listings.",
};

export default function SettingsPage() {
  return <SettingsView />;
}
