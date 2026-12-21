import type { Metadata } from "next";
import { TabletStudyDeskClient } from "@/components/study/desk/TabletStudyDeskClient";

export const metadata: Metadata = {
  title: "태블릿 합격 스터디 데스크 | Housing-Pro",
  description:
    "IM-H031N·안드로이드·아이패드 태블릿 최적화 2단 스터디 공간 — 어절 형광펜, 찍기 판별 텔레메트리, 2차 30단원 적응형 합격 스트림",
};

export default function TabletStudyDeskPage() {
  return <TabletStudyDeskClient />;
}
