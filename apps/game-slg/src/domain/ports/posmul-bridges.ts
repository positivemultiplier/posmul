/**
 * Phase 2 PosMul 코어 생태계 무중단 결합을 위한 도메인 포트(의존성 역전 경계)
 * - Phase 1: 테스트 스텁 어댑터 연결
 * - Phase 2: @posmul/auth-economy-sdk + prediction + donation 실어댑터로 교체
 */
export interface AuthenticatedActor {
  readonly userId: string;
  readonly email: string | null;
}

export interface IAuthPort {
  getCurrentActor(): Promise<AuthenticatedActor | null>;
}

export interface IPosmulEconomyPort {
  /** PosMul v3.0 헌법: 버티컬 활동 보상은 오직 PMP만 지급 (PMC 직접 지급 금지) */
  grantActivityPmp(params: {
    readonly userId: string;
    readonly amount: number;
    readonly activityKey: string;
  }): Promise<{ readonly granted: number; readonly capped: boolean }>;
}

export interface IPredictionBridgePort {
  /** 기부 성채 공성전 개방 시 '누가 이 성을 차지할 것인가?' 예측 게임 출제 */
  publishCitySiegePrediction(params: {
    readonly cityId: string;
    readonly cityName: string;
    readonly bountyTitle: string;
    readonly closesAtIso: string;
  }): Promise<{ readonly predictionGameId: string | null }>;

  /** 수성 확정 시 PosMul 예측 오라클 자동 정산 트리거 */
  settleCitySiegePrediction(params: {
    readonly predictionGameId: string;
    readonly winnerLabel: string;
  }): Promise<void>;
}

export interface IDonationBridgePort {
  /** 수성 확정 시 점령 세력 명의로 K-물품기부/기관기부 실행 기록 생성 */
  recordCityDonationVictory(params: {
    readonly cityId: string;
    readonly cityName: string;
    readonly bountyTitle: string;
    readonly winnerLabel: string;
    readonly estimatedValueKrw: number;
  }): Promise<{ readonly recorded: boolean }>;
}
