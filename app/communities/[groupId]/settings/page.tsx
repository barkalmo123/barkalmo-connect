import ResourceGovernanceSettings from "@/components/resource-governance-settings";
export default async function GroupSettings({params}:{params:Promise<{groupId:string}>}){const {groupId}=await params;return <main className="social-shell"><ResourceGovernanceSettings kind="group" id={groupId}/></main>}
