import { notFound } from "next/navigation";

export default function Workbench({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
