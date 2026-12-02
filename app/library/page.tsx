import type { Metadata } from "next";
import { LibraryView } from "@/src/components/LibraryView";

export const metadata: Metadata = {
  title: "Library",
  description: "Every saved Projukti product description with its SEO pack, sources and quality report.",
};

export default function LibraryPage() {
  return <LibraryView />;
}
