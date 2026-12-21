import ResourceGovernanceSettings from "@/components/resource-governance-settings";
export default async function PageSettings({params}:{params:Promise<{pageId:string}>}){const {pageId}=await params;return <main className="social-shell"><ResourceGovernanceSettings kind="page" id={pageId}/></main>}
