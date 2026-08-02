/** Typed IPC channel names shared between main and preload/renderer. */
export const IPC = {
  /** main -> renderer: a normalized AgentEvent */
  agentEvent: 'termispoof:agent-event',
  /** main -> renderer: an agent was created or updated (AgentView) */
  agentUpserted: 'termispoof:agent-upserted',
  /** main -> renderer: room traces updated (RoomTraces) */
  tracesUpdated: 'termispoof:traces-updated',
  /** main -> renderer: a new journal entry exists (JournalEntry) */
  journalAdded: 'termispoof:journal-added',
  /** main -> renderer: a new board pin exists (BoardPin) */
  pinAdded: 'termispoof:pin-added',
  /** renderer -> main (invoke): WorldSnapshot */
  getSnapshot: 'termispoof:get-snapshot',
  /** renderer -> main (invoke): JournalEntry[] for an agent */
  getJournal: 'termispoof:get-journal',
  /** renderer -> main (invoke): BoardPin[] for an agent (or house) */
  getBoard: 'termispoof:get-board',
  /** renderer -> main (invoke): rename an agent */
  renameAgent: 'termispoof:rename-agent',
  /** renderer -> main (invoke): start/stop sim playback */
  simControl: 'termispoof:sim-control',
  /** main -> renderer: a letter arrived in the mailbox (Letter) */
  mailAdded: 'termispoof:mail-added',
  /** renderer -> main (invoke): Letter[] newest first */
  getMail: 'termispoof:get-mail',
  /** renderer -> main (invoke): mark all mail read */
  markMailRead: 'termispoof:mark-mail-read',
  /** renderer -> main (invoke, dev): force a letter delivery now */
  deliverMailNow: 'termispoof:deliver-mail-now',
  /** main -> renderer: a keepsake appeared in a room (Keepsake) */
  keepsakeAdded: 'termispoof:keepsake-added',
  /** renderer -> main (invoke): Keepsake[] for an agent */
  getKeepsakes: 'termispoof:get-keepsakes',
  /** renderer -> main (invoke): give an agent a gift item */
  giveGift: 'termispoof:give-gift',
  /** main -> renderer: homes list changed (Home[]) */
  homesChanged: 'termispoof:homes-changed',
  /** renderer -> main (invoke): create a home, returns Home */
  createHome: 'termispoof:create-home',
  /** renderer -> main (invoke): rename a home */
  renameHome: 'termispoof:rename-home',
  /** renderer -> main (invoke): set a home's interior design */
  setHomeDesign: 'termispoof:set-home-design',
  /** renderer -> main (invoke): move agent to a home (or null = unhouse) */
  moveAgent: 'termispoof:move-agent',
  /** renderer -> main (invoke): all settings as Record<string,string> */
  getSettings: 'termispoof:get-settings',
  /** renderer -> main (invoke): set one setting */
  setSetting: 'termispoof:set-setting',
  /** renderer -> main (invoke): patch an agent's name/color/persona/accessory */
  updateAgent: 'termispoof:update-agent',
  /** renderer -> main (invoke): reroll an agent's persona, returns the new Persona */
  regeneratePersona: 'termispoof:regenerate-persona'
} as const
