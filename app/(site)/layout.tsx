import { SiteFooter } from "@/components/site/SiteFooter";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flow-root">
      {children}
      <SiteFooter />
    </div>
  );
}
