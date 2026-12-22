/**
 * Campaigns being built by this running server (audit B6). A campaign row says
 * 'building' for as long as its build runs; if the server stopped in the middle,
 * the row still says so and nothing is working on it. Only this set tells the
 * two apart, the way the next chapter's build already does it.
 */
const running = new Set();

export const startBuild = (campaignId) => running.add(Number(campaignId));
export const endBuild = (campaignId) => running.delete(Number(campaignId));
export const isBuilding = (campaignId) => running.has(Number(campaignId));

/** The campaign row with an interrupted build read as what it is: failed, and ready to be tried again. */
export function withLiveBuildState(campaign) {
  if (campaign?.build_state !== 'building' || isBuilding(campaign.id)) return campaign;
  return { ...campaign, build_state: 'failed', build_error: 'The build was interrupted.' };
}
