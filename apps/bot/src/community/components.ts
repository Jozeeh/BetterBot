import type { ButtonInteraction } from 'discord.js';
import { prisma } from '@betterbot/db/client';

/**
 * Gestiona las interacciones de botón de encuestas y sorteos. Los
 * identificadores siguen el formato `tipo:recurso:opcional`.
 */
export class ComponentEvents {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  async handle(interaction: ButtonInteraction): Promise<boolean> {
    const [scope, first, second] = interaction.customId.split(':');

    if (scope === 'giveaway') {
      await this.handleGiveaway(interaction, first ?? '');
      return true;
    }

    if (scope === 'poll') {
      await this.handlePoll(interaction, first ?? '', second ?? '');
      return true;
    }

    return false;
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

  private async handlePoll(
    interaction: ButtonInteraction,
    pollId: string,
    optionId: string,
  ): Promise<void> {
    const poll = await prisma.poll.findFirst({
      where: { id: pollId, botId: this.botId },
      include: { options: true },
    });

    if (!poll || poll.closedAt) {
      await interaction.reply({ content: 'Esta encuesta ya está cerrada.', ephemeral: true });
      return;
    }

    const option = poll.options.find((entry) => entry.id === optionId);
    if (!option) {
      await interaction.reply({ content: 'Opción no encontrada.', ephemeral: true });
      return;
    }

    await prisma.pollOption.update({
      where: { id: option.id },
      data: { votes: { increment: 1 } },
    });

    const updated = await prisma.poll.findUnique({
      where: { id: pollId },
      include: { options: { orderBy: { position: 'asc' } } },
    });

    const lines = (updated?.options ?? []).map(
      (entry) => `${entry.position + 1}. ${entry.label} — ${entry.votes} votos`,
    );

    await interaction.reply({
      content: `Voto registrado en **${poll.question}**.\n${lines.join('\n')}`,
      ephemeral: true,
    });
  }
}
