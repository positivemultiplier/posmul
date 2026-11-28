import type {
  AuthenticatedActor,
  IAuthPort,
  IDonationBridgePort,
  IPosmulEconomyPort,
  IPredictionBridgePort,
} from "@/domain/ports/posmul-bridges";
import { createServerSupabaseClient } from "../supabase/server";

/**
 * Supabase SSR 쿠키 기반 서버 인증 어댑터 (Phase 1·2 공용)
 * - Phase 2 PosMul 서브도메인 SSO 쿠키와 동일 인터페이스로 무중단 호환
 */
export class SupabaseAuthAdapter implements IAuthPort {
  async getCurrentActor(): Promise<AuthenticatedActor | null> {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return {
      userId: user.id,
      email: user.email ?? null,
    };
  }
}

/** Phase 1 테스트 스텁: Phase 2에 @posmul/auth-economy-sdk 실어댑터로 교체 */
export class Phase1EconomyStubAdapter implements IPosmulEconomyPort {
  async grantActivityPmp(): Promise<{ readonly granted: number; readonly capped: boolean }> {
    return { granted: 0, capped: false };
  }
}

export class Phase1PredictionStubAdapter implements IPredictionBridgePort {
  async publishCitySiegePrediction(): Promise<{ readonly predictionGameId: string | null }> {
    return { predictionGameId: null };
  }
  async settleCitySiegePrediction(): Promise<void> {
    return;
  }
}

export class Phase1DonationStubAdapter implements IDonationBridgePort {
  async recordCityDonationVictory(): Promise<{ readonly recorded: boolean }> {
    return { recorded: true };
  }
}
