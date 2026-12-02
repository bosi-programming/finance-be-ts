import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { type AppState, type StoredAppState } from './app-state.entity';
import { AppStateRepository } from './app-state.repository';

const STORED_FIELDS = {
  state: true,
  updatedAt: true,
} satisfies Prisma.AppStateSelect;

type StoredRow = Prisma.AppStateGetPayload<{ select: typeof STORED_FIELDS }>;

function toStoredAppState(row: StoredRow): StoredAppState {
  return { state: row.state as unknown as AppState, updatedAt: row.updatedAt };
}

function toJson(state: AppState): Prisma.InputJsonObject {
  return state as unknown as Prisma.InputJsonObject;
}

@Injectable()
export class PgAppStateRepository extends AppStateRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async find(userId: number): Promise<StoredAppState | null> {
    const row = await this.prisma.appState.findUnique({
      where: { userId },
      select: STORED_FIELDS,
    });
    return row === null ? null : toStoredAppState(row);
  }

  async save(
    userId: number,
    state: AppState,
    updatedAt: Date,
  ): Promise<StoredAppState> {
    const data = { state: toJson(state), updatedAt };
    const row = await this.prisma.appState.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
      select: STORED_FIELDS,
    });
    return toStoredAppState(row);
  }
}
