import Aimos from "@/components/Aimos";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export default async function P({ searchParams }: { searchParams: Promise<{ ch?: string }> }) { const { ch } = await searchParams; return <Aimos mode="publications" channel={ch} />; }
