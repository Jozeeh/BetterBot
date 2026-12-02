export {
  PermissionBits,
  calculatePermissions,
  buildInviteUrl,
  DiscordLimits,
  MAX_ROLES_PER_MESSAGE,
  MAX_ROLES_PER_SELECT,
} from './limits';
export { commands, getCommand, commandsByCategory } from './commands';
export type { CommandDefinition, CommandCategory } from './commands';
export {
  automodRules,
  getRule,
  punishmentLabels,
  isPunishmentType,
  parsePunishments,
  serializePunishments,
} from './automod/rules';
export type {
  AutomodRuleKey,
  AutomodRuleDefinition,
  Punishment,
  PunishmentType,
} from './automod/rules';
export {
  evaluateMessage,
  containsInvite,
  extractDomains,
  capsRatio,
  containsWord,
  matchesDomain,
  isSafeAttachment,
  unsafeAttachments,
} from './automod/evaluate';
export type { MessageSnapshot, EnabledRule, Violation, EvaluationInput } from './automod/evaluate';
export {
  planDistribution,
  fitsSingleMessage,
  totalMessages,
  normalizeEmoji,
  isCustomEmoji,
} from './roles/distribution';
export type { RolePair, DistributionPlan } from './roles/distribution';
export {
  reactionRoleTypes,
  behaviorFor,
  isReactionRoleType,
  planRoleChange,
} from './roles/behavior';
export type { ReactionRoleType, ReactionRoleBehavior, InteractionPlan } from './roles/behavior';
export { planPollVote, tallyVotes, formatTally } from './community/voting';
export type { PollVoteAction, PollVoteInput, PollVotePlan, PollTally } from './community/voting';
export { planSuggestionVote, scoreVotes, suggestionColor } from './community/suggestions';
export type {
  SuggestionVoteValue,
  SuggestionVoteInput,
  SuggestionVotePlan,
  SuggestionScore,
} from './community/suggestions';
export { planRankChange, effectiveRank, validateRank } from './roles/ranks';
export type { RankEntry, RankAssignment } from './roles/ranks';
export { planBulkRole, chunkMembers } from './roles/bulk';
export type { BulkRoleTarget, BulkMember, BulkRolePlan } from './roles/bulk';
export { resolveTagName } from './content/tags';
export type { TagLookupEntry } from './content/tags';
export { resolveCardStyle, normalizeHex, opacityToAlpha, DEFAULT_CARD_STYLE } from './levels/style';
export type { LevelCardStyle } from './levels/style';
export { dumpMembers, joinPosition, relativeDate, formatMemberList } from './utilities/members';
export type { MemberDumpEntry, MemberDumpMode, MemberDumpResult } from './utilities/members';
export {
  PERMISSION_LABELS,
  BOT_REQUIRED_PERMISSIONS,
  summarizePermissions,
  chunkPermissionLabels,
  formatServerInfo,
  describeCharacters,
} from './utilities/info';
export type { PermissionSummary, ServerInfoInput, CharacterInfo } from './utilities/info';
export {
  validateEmbed,
  countEmbedCharacters,
  toColorNumber,
  toColorHex,
  toDiscordEmbed,
  parseEmbedJson,
} from './embeds/builder';
export type { EmbedDraft, EmbedField, EmbedIssue, EmbedValidation } from './embeds/builder';
export {
  ChannelTypes,
  isSnowflake,
  parseMessageReference,
  messageUrl,
  computeChannelPermissions,
  canSendEmbeds,
  listSendableChannels,
  isOwnMessage,
  extractMessageEmbed,
  buildEmbedMessagePayload,
} from './embeds/messages';
export type {
  MessageReference,
  ApiChannel,
  ApiRole,
  ApiMessage,
  ApiPermissionOverwrite,
  PermissionContext,
  SendableChannel,
  EmbedExtraction,
} from './embeds/messages';
