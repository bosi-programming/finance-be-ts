import { type AppState, type StoredAppState } from './app-state.entity';

export abstract class AppStateRepository {
  abstract find(userId: number): Promise<StoredAppState | null>;
  abstract save(
    userId: number,
    state: AppState,
    updatedAt: Date,
  ): Promise<StoredAppState>;
}
