-- ==============================================================================
-- pro.posmul.com 범용 성장 엔진 (정원 · 플래너 · 스터디룸 · 열매 아카이브)
-- Schema: vertical_housing (확정 결정 2-A: 기존 수험/실무 스키마 내 확장)
-- ==============================================================================

-- 1. 장기 거목 (영구 축적 루프)
CREATE TABLE IF NOT EXISTS vertical_housing.big_trees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    species TEXT NOT NULL DEFAULT 'APPLE',
    total_nutrients INT NOT NULL DEFAULT 0,
    total_focus_minutes INT NOT NULL DEFAULT 0,
    branch_count INT NOT NULL DEFAULT 0,
    fruit_count INT NOT NULL DEFAULT 0,
    golden_fruit_count INT NOT NULL DEFAULT 0,
    is_wilting BOOLEAN NOT NULL DEFAULT false,
    stage INT NOT NULL DEFAULT 1,
    is_archived_to_forest BOOLEAN NOT NULL DEFAULT false,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_big_trees_species CHECK (species IN ('APPLE', 'GRAPE_OLIVE', 'SUNFLOWER_WHEAT', 'HERB_LAVENDER')),
    CONSTRAINT chk_big_trees_stage CHECK (stage BETWEEN 1 AND 4),
    CONSTRAINT chk_big_trees_nonneg CHECK (
        total_nutrients >= 0 AND total_focus_minutes >= 0 AND
        branch_count >= 0 AND fruit_count >= 0 AND golden_fruit_count >= 0
    )
);

-- 2. 범용 성장 씨앗 프로젝트 (EXAM_REVIEW / READING / SKILL_WORK / ROUTINE)
CREATE TABLE IF NOT EXISTS vertical_housing.seed_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    big_tree_id UUID REFERENCES vertical_housing.big_trees(id) ON DELETE SET NULL,
    category TEXT NOT NULL DEFAULT 'EXAM_REVIEW',
    crop_species TEXT NOT NULL DEFAULT 'APPLE',
    title TEXT NOT NULL,
    description TEXT,
    target_rounds INT NOT NULL DEFAULT 3,
    is_public_template BOOLEAN NOT NULL DEFAULT false,
    legacy_book_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_seed_projects_category CHECK (category IN ('EXAM_REVIEW', 'READING', 'SKILL_WORK', 'ROUTINE')),
    CONSTRAINT chk_seed_projects_species CHECK (crop_species IN ('APPLE', 'GRAPE_OLIVE', 'SUNFLOWER_WHEAT', 'HERB_LAVENDER')),
    CONSTRAINT chk_seed_projects_rounds CHECK (target_rounds BETWEEN 1 AND 100)
);

-- 3. 계층형 목차 단위 (대/중/소단원 + O/★/X + 망각곡선 잡초 트리거)
CREATE TABLE IF NOT EXISTS vertical_housing.study_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES vertical_housing.seed_projects(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES vertical_housing.study_units(id) ON DELETE CASCADE,
    order_index INT NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    completed_rounds INT NOT NULL DEFAULT 0,
    target_rounds INT NOT NULL DEFAULT 3,
    mastery_mark TEXT NOT NULL DEFAULT 'NONE',
    estimated_minutes INT NOT NULL DEFAULT 30,
    scheduled_date DATE,
    last_reviewed_at TIMESTAMPTZ,
    next_forgetting_review_at TIMESTAMPTZ,
    legacy_topic_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_study_units_mark CHECK (mastery_mark IN ('NONE', 'O', 'STAR', 'X')),
    CONSTRAINT chk_study_units_rounds CHECK (completed_rounds >= 0 AND target_rounds BETWEEN 1 AND 100)
);

-- 4. 일일 3x3 (확장 4x4) 격자 밭 (단기 루프)
CREATE TABLE IF NOT EXISTS vertical_housing.daily_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_date DATE NOT NULL,
    grid_size INT NOT NULL DEFAULT 3,
    self_predicted_count INT,
    self_calibration_claimed BOOLEAN NOT NULL DEFAULT false,
    cells JSONB NOT NULL DEFAULT '[]'::jsonb,
    bingo_lines_completed INT NOT NULL DEFAULT 0,
    is_full_harvest BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_daily_fields_user_date UNIQUE (user_id, field_date),
    CONSTRAINT chk_daily_fields_grid CHECK (grid_size IN (3, 4)),
    CONSTRAINT chk_daily_fields_predicted CHECK (self_predicted_count IS NULL OR self_predicted_count BETWEEN 0 AND 16)
);

-- 5. 실시간 스터디룸 집중 세션
CREATE TABLE IF NOT EXISTS vertical_housing.focus_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    room_id TEXT NOT NULL,
    room_type TEXT NOT NULL DEFAULT 'OPEN_QUIET',
    study_unit_id UUID REFERENCES vertical_housing.study_units(id) ON DELETE SET NULL,
    target_cell_index INT,
    bgm_source JSONB NOT NULL DEFAULT '{"type":"DEFAULT","trackId":"none"}'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    duration_seconds INT NOT NULL DEFAULT 0,
    fireflies_received INT NOT NULL DEFAULT 0,
    fireflies_sent INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_focus_sessions_room_type CHECK (room_type IN ('SAME_TREE', 'NIGHT_OWL', 'CAMPFIRE_CRAM', 'OPEN_QUIET', 'SOLO')),
    CONSTRAINT chk_focus_sessions_nonneg CHECK (duration_seconds >= 0 AND fireflies_received >= 0 AND fireflies_sent >= 0)
);

-- 6. 열매 아카이브 (BYO-LLM 소크라테스 회고 지식 카드)
CREATE TABLE IF NOT EXISTS vertical_housing.fruit_memories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES vertical_housing.seed_projects(id) ON DELETE SET NULL,
    study_unit_id UUID REFERENCES vertical_housing.study_units(id) ON DELETE SET NULL,
    focus_session_id UUID REFERENCES vertical_housing.focus_sessions(id) ON DELETE SET NULL,
    unit_title TEXT NOT NULL,
    crop_species TEXT NOT NULL DEFAULT 'APPLE',
    grade TEXT NOT NULL DEFAULT 'NORMAL',
    ai_prompt_question TEXT NOT NULL,
    user_reflection TEXT NOT NULL,
    ai_summary_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_fruit_memories_species CHECK (crop_species IN ('APPLE', 'GRAPE_OLIVE', 'SUNFLOWER_WHEAT', 'HERB_LAVENDER')),
    CONSTRAINT chk_fruit_memories_grade CHECK (grade IN ('NORMAL', 'GOLDEN'))
);

-- 7. 스터디룸 이슬 방명록 (아침 초기화 비언어 응원 한 줄)
CREATE TABLE IF NOT EXISTS vertical_housing.study_room_dew_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    room_id TEXT NOT NULL,
    logical_date DATE NOT NULL,
    author_nickname TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_dew_note_len CHECK (char_length(message) BETWEEN 1 AND 80)
);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_big_trees_user ON vertical_housing.big_trees(user_id, is_archived_to_forest);
CREATE INDEX IF NOT EXISTS idx_seed_projects_user ON vertical_housing.seed_projects(user_id, category);
CREATE INDEX IF NOT EXISTS idx_seed_projects_public ON vertical_housing.seed_projects(is_public_template) WHERE is_public_template = true;
CREATE INDEX IF NOT EXISTS idx_study_units_project ON vertical_housing.study_units(project_id, order_index);
CREATE INDEX IF NOT EXISTS idx_study_units_user_review ON vertical_housing.study_units(user_id, next_forgetting_review_at);
CREATE INDEX IF NOT EXISTS idx_daily_fields_user_date ON vertical_housing.daily_fields(user_id, field_date DESC);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_started ON vertical_housing.focus_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_fruit_memories_user_created ON vertical_housing.fruit_memories(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dew_notes_room_date ON vertical_housing.study_room_dew_notes(room_id, logical_date, created_at DESC);

-- RLS 활성화
ALTER TABLE vertical_housing.big_trees ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.seed_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.study_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.daily_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.fruit_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.study_room_dew_notes ENABLE ROW LEVEL SECURITY;

-- RLS 정책 ((select auth.uid()) 패턴 준수, 쓰기 USING(true) 금지)
CREATE POLICY big_trees_owner_all ON vertical_housing.big_trees
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY seed_projects_owner_all ON vertical_housing.seed_projects
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY seed_projects_public_select ON vertical_housing.seed_projects
    FOR SELECT USING (is_public_template = true);

CREATE POLICY study_units_owner_all ON vertical_housing.study_units
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY daily_fields_owner_all ON vertical_housing.daily_fields
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY focus_sessions_owner_all ON vertical_housing.focus_sessions
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY fruit_memories_owner_all ON vertical_housing.fruit_memories
    FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY dew_notes_read_recent ON vertical_housing.study_room_dew_notes
    FOR SELECT USING (logical_date >= (CURRENT_DATE - 1));

CREATE POLICY dew_notes_owner_insert ON vertical_housing.study_room_dew_notes
    FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY dew_notes_owner_delete ON vertical_housing.study_room_dew_notes
    FOR DELETE USING ((select auth.uid()) = user_id);
