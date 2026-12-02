import type { ButtonInteraction } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import {
  formatTally,
  planPollVote,
  planSuggestionVote,
  scoreVotes,
  tallyVotes,
  type SuggestionVoteValue,
} from '@betterbot/discord';

/**
 * Gestiona las interacciones de botón de encuestas, sorteos y sugerencias.
 * Los identificadores siguen el formato `tipo:recurso:opcional[:dato]`.
 */
export class ComponentEvents {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  async handle(interaction: ButtonInteraction): Promise<boolean> {
    const [scope, first, second, third] = interaction.customId.split(':');

    switch (scope) {
      case 'giveaway':
        await this.handleGiveaway(interaction, first ?? '');
        return true;
      case 'poll':
        await this.handlePoll(interaction, first ?? '', second ?? '');
        return true;
      case 'suggestion':
        await this.handleSuggestionVote(
          interaction,
          first ?? '',
          Number(second ?? '0') as SuggestionVoteValue,
        );
        return true;
      case 'suggestion-decide':
        await this.handleSuggestionDecision(interaction, first ?? '', third ?? '');
        return true;
      default:
        return false;
    }
  }

  private async handleGiveaway(interaction: ButtonInteraction, giveawayId: string): Promise<void> {
    const giveaway = await prisma.giveaway.findFirst({
      where: { id: giveawayId, botId: this.botId },
    });

    if (!giveaway || giveaway.status !== 'active') {
      await interaction.reply({ content: 'Este sorteo ya no está activo.', ephemeral: true });
      return;
    }

    const existing = await prisma.giveawayEntry.findUnique({
      where: { giveawayId_userId: { giveawayId, userId: interaction.user.id } },
    });

    if (existing) {
      await prisma.giveawayEntry.delete({ where: { id: existing.id } });
      await interaction.reply({
        content: 'Se retiró tu participación del sorteo.',
        ephemeral: true,
      });
      return;
    }

    await prisma.giveawayEntry.create({
      data: { giveawayId, userId: interaction.user.id },
    });

    await interaction.reply({ content: 'Participas en el sorteo.', ephemeral: true });
  }

  /**
   * Registra un voto de encuesta. En modo único reemplaza el voto anterior; en
   * modo múltiple convive con los demás. El mismo botón retira el voto.
   */
  private async handlePoll(
    interaction: ButtonInteraction,
    pollId: string,
    optionId: string,
  ): Promise<void> {
    const poll = await prisma.poll.findFirst({
      where: { id: pollId, botId: this.botId },
      include: { options: { orderBy: { position: 'asc' } } },
    });

    if (!poll || poll.closedAt) {
      await interaction.reply({ content: 'Esta encuesta ya está cerrada.', ephemeral: true });
      return;
    }

    if (!poll.options.some((option) => option.id === optionId)) {
      await interaction.reply({ content: 'Opción no encontrada.', ephemeral: true });
      return;
    }

    const existing = await prisma.pollVote.findMany({
      where: { pollId, userId: interaction.user.id },
      select: { optionId: true },
    });

    const currentOptionIds = existing.map((vote) => vote.optionId);
    const hasVoted = currentOptionIds.includes(optionId);

    const plan = planPollVote({
      multi: poll.multi,
      optionId,
      currentOptionIds,
      action: hasVoted ? 'remove' : 'add',
    });

    if (!plan.ignored) {
      if (plan.remove.length > 0) {
        await prisma.pollVote.deleteMany({
          where: { pollId, userId: interaction.user.id, optionId: { in: plan.remove } },
        });
      }

      for (const target of plan.add) {
        await prisma.pollVote
          .create({ data: { pollId, optionId: target, userId: interaction.user.id } })
          .catch(() => undefined);
      }
    }

    const votes = await prisma.pollVote.findMany({
      where: { pollId },
      select: { optionId: true, userId: true },
    });

    const tally = tallyVotes(poll.options, votes, poll.multi);
    const prefix = plan.ignored
      ? (plan.reason ?? 'Voto sin cambios.')
      : hasVoted
        ? 'Voto retirado.'
        : 'Voto registrado.';

    await interaction.reply({
      content: `${prefix}\n${formatTally(tally)}`,
      ephemeral: true,
    });

    await this.refreshPollMessage(interaction, pollId, tally);
  }

  private async refreshPollMessage(
    interaction: ButtonInteraction,
    pollId: string,
    tally: Array<{ label: string; votes: number; percentage: number }>,
  ): Promise<void> {
    const poll = await prisma.poll.findUnique({ where: { id: pollId } });
    if (!poll?.messageId || !poll.channelId) {
      return;
    }

    const channel = await interaction.client.channels.fetch(poll.channelId).catch(() => null);
    if (!channel?.isTextBased() || !('messages' in channel)) {
      return;
    }

    const message = await channel.messages.fetch(poll.messageId).catch(() => null);
    if (!message) {
      return;
    }

    const description = tally
      .map((entry, index) => `${index + 1}. ${entry.label} — ${entry.votes} (${entry.percentage}%)`)
      .join('\n');

    const embed = message.embeds[0];
    await message
      .edit({
        embeds: [
          {
            ...(embed?.toJSON() ?? {}),
            description,
            color: 0xfaa61a,
          },
        ],
      })
      .catch(() => undefined);
  }

  private async handleSuggestionVote(
    interaction: ButtonInteraction,
    suggestionId: string,
    requested: SuggestionVoteValue,
  ): Promise<void> {
    const suggestion = await prisma.suggestion.findFirst({
      where: { id: suggestionId, botId: this.botId },
    });

    if (!suggestion) {
      await interaction.reply({ content: 'Sugerencia no encontrada.', ephemeral: true });
      return;
    }

    const current = await prisma.suggestionVote.findUnique({
      where: { suggestionId_userId: { suggestionId, userId: interaction.user.id } },
    });

    const currentValue =
      current === null ? null : ((current.value > 0 ? 1 : -1) as SuggestionVoteValue);

    const plan = planSuggestionVote({
      currentValue,
      requested,
      closed: suggestion.status !== 'pending',
    });

    if (plan.ignored) {
      await interaction.reply({
        content: plan.reason ?? 'No se puede votar esta sugerencia.',
        ephemeral: true,
      });
      return;
    }

    if (plan.remove) {
      await prisma.suggestionVote
        .deleteMany({ where: { suggestionId, userId: interaction.user.id } })
        .catch(() => undefined);
    } else {
      await prisma.suggestionVote.upsert({
        where: { suggestionId_userId: { suggestionId, userId: interaction.user.id } },
        update: { value: plan.value },
        create: { suggestionId, userId: interaction.user.id, value: plan.value },
      });
    }

    const votes = await prisma.suggestionVote.findMany({
      where: { suggestionId },
      select: { value: true },
    });
    const score = scoreVotes(votes);

    await interaction.reply({
      content: `Tu voto se registró. Balance actual: 👍 ${score.up} · 👎 ${score.down} (${score.score}).`,
      ephemeral: true,
    });

    await this.refreshSuggestionMessage(
      interaction,
      suggestion.messageId,
      suggestion.content,
      score,
    );
  }

  private async refreshSuggestionMessage(
    interaction: ButtonInteraction,
    messageId: string | null,
    content: string,
    score: ReturnType<typeof scoreVotes>,
  ): Promise<void> {
    if (!messageId) {
      return;
    }

    const channel = interaction.channel;
    if (!channel?.isTextBased() || !('messages' in channel)) {
      return;
    }

    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (!message) {
      return;
    }

    await message
      .edit({
        embeds: [
          {
            description: content.slice(0, 4000),
            color: 0x5865f2,
            fields: [
              { name: 'A favor', value: String(score.up), inline: true },
              { name: 'En contra', value: String(score.down), inline: true },
              { name: 'Balance', value: String(score.score), inline: true },
            ],
          },
        ],
      })
      .catch(() => undefined);
  }

  private async handleSuggestionDecision(
    interaction: ButtonInteraction,
    suggestionId: string,
    status: string,
  ): Promise<void> {
    const allowed = ['approved', 'denied', 'considered', 'implemented'];
    if (!allowed.includes(status)) {
      return;
    }

    await prisma.suggestion.updateMany({
      where: { id: suggestionId, botId: this.botId },
      data: { status, decidedAt: new Date() },
    });

    await interaction.reply({ content: 'Decisión registrada.', ephemeral: true });
  }
}
