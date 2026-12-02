import { type AppState, type StoredAppState } from '../app-state.entity';

export class AppStateResponseDto {
  state!: AppState;
  updatedAt!: string;
}

export function toAppStateResponse(
  stored: StoredAppState,
): AppStateResponseDto {
  return { state: stored.state, updatedAt: stored.updatedAt.toISOString() };
}
